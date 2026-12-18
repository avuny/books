import { describe, expect, it } from 'vitest';
import {
  buildDashboardWidgetQuery,
  changeTone,
  formatDashboardChange,
  formatDashboardMoney,
  normalizeAttention,
  normalizeCashBreakdown,
  normalizeCashOnHand,
  normalizeDashboardLayout,
  normalizeDashboardWidget,
  normalizeDashboardWidgetData,
  normalizeIncome,
  normalizeMainChart,
  normalizeNetProfit,
  normalizePayables,
  normalizePurchases,
  normalizeReceivables,
  normalizeRecentActivity,
  normalizeSales,
  normalizeStockSnapshot,
  normalizeStockValue,
  parseKpi,
  parseWith,
  sharePercent,
  AgingDataSchema,
  ChartDataSchema,
} from '../dashboard-api';

/** Payloads below are copied from the web normaliser tests
 * (`apps/web/src/features/dashboard-module/lib/*.test.ts` and
 * `dashboard-api.test.ts`) and from the shapes the server handlers emit
 * (`apps/server/src/api/modules/dashboard/dashboard.{money,documents,aging,
 * attention,activity,chart,stock}.ts`). No response fields are invented. */

describe('dashboard response normalization', () => {
  it('keeps the server-selected widget order, including empty layouts', () => {
    expect(
      normalizeDashboardLayout({ success: true, data: { widgets: [] } })
        .widgets,
    ).toEqual([]);
    expect(
      normalizeDashboardLayout({
        success: true,
        data: { widgets: [{ id: 'sales', size: 'kpi' }] },
      }).widgets[0]?.id,
    ).toBe('sales');
  });

  it('keeps exact money strings and the stated scope', () => {
    expect(
      normalizeDashboardWidget({
        success: true,
        data: {
          id: 'sales',
          scope: 'organization',
          data: { value: '9007199254740993' },
        },
      }).data.value,
    ).toBe('9007199254740993');
  });

  it('rejects missing scope, unknown widgets and malformed layouts', () => {
    expect(() =>
      normalizeDashboardWidget({
        success: true,
        data: { id: 'sales', data: {} },
      }),
    ).toThrow();
    expect(() =>
      normalizeDashboardWidget({
        success: true,
        data: { id: 'unknown', scope: 'organization', data: {} },
      }),
    ).toThrow();
    expect(() =>
      normalizeDashboardLayout({
        success: true,
        data: { widgets: [{ id: 'sales' }] },
      }),
    ).toThrow();
  });

  it('rejects a body without the success envelope', () => {
    expect(() =>
      normalizeDashboardLayout({ widgets: [] }),
    ).toThrow();
    expect(() =>
      normalizeDashboardWidget({
        success: false,
        code: 'ROLE_PERMISSION_DENIED',
        message: 'Forbidden',
      }),
    ).toThrow();
  });
});

describe('parseKpi', () => {
  it('accepts a compared money value', () => {
    expect(
      parseKpi({
        currency: 'EGP',
        value: '123456',
        previous: null,
        changeBp: null,
      }),
    ).toMatchObject({ value: '123456', previous: null });
  });

  it('rejects a malformed value instead of showing zero', () => {
    expect(
      parseKpi({
        currency: 'EGP',
        value: '12.5',
        previous: null,
        changeBp: null,
      }),
    ).toBeNull();
    expect(parseKpi({ currency: 'EGP' })).toBeNull();
  });

  it('keeps an exact value above the safe integer', () => {
    expect(
      parseKpi({
        currency: 'USD',
        value: '9007199254740993123',
        previous: '1',
        changeBp: '5',
      })?.value,
    ).toBe('9007199254740993123');
  });
});

describe('per-widget KPI normalisers', () => {
  it('normalizes a net sales widget (posted invoices minus credit notes)', () => {
    const sales = normalizeSales({
      currency: 'EGP',
      from: '2026-11-01',
      to: '2026-11-30',
      value: '500000',
      previous: '400000',
      changeBp: '2500',
      basis: 'net',
      otherCurrencyCount: 2,
    });
    expect(sales).toMatchObject({ value: '500000', basis: 'net' });
    expect(normalizeDashboardWidgetData('sales', sales)).toEqual(sales);
  });

  it('normalizes a gross sales widget (caller cannot read credit notes)', () => {
    expect(
      normalizeSales({
        currency: 'EGP',
        from: '2026-11-01',
        to: '2026-11-30',
        value: '500000',
        previous: null,
        changeBp: null,
        basis: 'gross',
        otherCurrencyCount: 0,
      }),
    ).toMatchObject({ basis: 'gross', previous: null });
  });

  it('normalizes net profit with its margin in basis points', () => {
    expect(
      normalizeNetProfit({
        currency: 'EGP',
        from: '2026-11-01',
        to: '2026-11-30',
        value: '120000',
        previous: '100000',
        changeBp: '2000',
        marginBp: '2400',
        previousMarginBp: '2500',
      }),
    ).toMatchObject({ value: '120000', marginBp: '2400' });
  });

  it('normalizes cash on hand as of the period end', () => {
    expect(
      normalizeCashOnHand({
        currency: 'EGP',
        asOf: '2026-11-30',
        value: '75000',
        previous: '80000',
        changeBp: '-625',
      }),
    ).toMatchObject({ asOf: '2026-11-30', value: '75000' });
  });

  it('normalizes purchases and stock value through the same KPI shape', () => {
    expect(
      normalizePurchases({
        currency: 'EGP',
        from: '2026-11-01',
        to: '2026-11-30',
        value: '300000',
        previous: null,
        changeBp: null,
        otherCurrencyCount: 1,
      }),
    ).toMatchObject({ value: '300000' });
    expect(
      normalizeStockValue({
        currency: 'EGP',
        asOf: '2026-11-30',
        value: '950000',
        previous: '900000',
        changeBp: '555',
      }),
    ).toMatchObject({ value: '950000' });
    expect(normalizeIncome({ value: '1.5' })).toBeNull();
  });

  it('dispatches every KPI id and returns null for a malformed payload', () => {
    const data = {
      currency: 'EGP',
      value: '1',
      previous: null,
      changeBp: null,
    };
    for (const id of [
      'income',
      'expenses',
      'net_profit',
      'cash_on_hand',
      'sales',
      'purchases',
      'stock_value',
    ] as const) {
      expect(normalizeDashboardWidgetData(id, data)).toMatchObject({
        value: '1',
      });
    }
    expect(normalizeDashboardWidgetData('income', { value: 'x' })).toBeNull();
  });
});

describe('changeTone', () => {
  it('is neutral without a base or without change', () => {
    expect(changeTone('income', null)).toBe('neutral');
    expect(changeTone('income', '0')).toBe('neutral');
  });

  it('treats a rise as good for income and bad for expenses', () => {
    expect(changeTone('income', '500')).toBe('good');
    expect(changeTone('expenses', '500')).toBe('bad');
    expect(changeTone('purchases', '-500')).toBe('good');
    expect(changeTone('net_profit', '-1')).toBe('bad');
  });
});

describe('widget parsing', () => {
  it('accepts a chart and refuses a decimal value', () => {
    const ok = {
      currency: 'EGP',
      series: [
        {
          key: 'income',
          basis: 'ledger',
          points: [{ month: '2026-11', value: '100' }],
          otherCurrencyCount: 0,
        },
      ],
    };
    expect(parseWith(ChartDataSchema, ok)).not.toBeNull();
    expect(
      parseWith(ChartDataSchema, {
        ...ok,
        series: [
          {
            ...ok.series[0],
            points: [{ month: '2026-11', value: '1.5' }],
          },
        ],
      }),
    ).toBeNull();
  });

  it('refuses an aging response without a currency', () => {
    expect(parseWith(AgingDataSchema, { asOf: '2026-11-30' })).toBeNull();
  });

  it('normalizes the main chart with ledger and document series', () => {
    const chart = normalizeMainChart({
      currency: 'EGP',
      truncated: false,
      series: [
        {
          key: 'income',
          basis: 'ledger',
          points: [
            { month: '2026-10', value: '100000' },
            { month: '2026-11', value: '120000' },
          ],
          otherCurrencyCount: 0,
        },
        {
          key: 'expenses',
          basis: 'ledger',
          points: [
            { month: '2026-10', value: '80000' },
            { month: '2026-11', value: '90000' },
          ],
          otherCurrencyCount: 0,
        },
      ],
    });
    expect(chart?.series).toHaveLength(2);
    expect(chart?.series[0]?.points[1]).toEqual({
      month: '2026-11',
      value: '120000',
    });
    expect(
      normalizeDashboardWidgetData('main_chart', {
        currency: 'EGP',
        series: [],
      }),
    ).toEqual({ currency: 'EGP', series: [] });
  });

  it('normalizes receivables and payables aging buckets', () => {
    const aging = {
      currency: 'EGP',
      asOf: '2026-11-30',
      buckets: {
        CURRENT: '100000',
        DAYS_1_30: '20000',
        DAYS_31_60: '5000',
        DAYS_61_90: '0',
        OVER_90: '15000',
      },
      total: '140000',
      overdue: '40000',
      partyCount: 4,
      otherCurrencies: ['USD'],
      otherCurrencyRows: 1,
    };
    expect(normalizeReceivables(aging)).toMatchObject({
      total: '140000',
      overdue: '40000',
      partyCount: 4,
    });
    expect(normalizePayables({ ...aging, currency: 'EGP' })).toMatchObject({
      total: '140000',
    });
    expect(
      normalizeDashboardWidgetData('receivables', aging),
    ).toMatchObject({ total: '140000' });
    expect(normalizeReceivables({ ...aging, total: '14.5' })).toBeNull();
  });

  it('normalizes the cash breakdown with its mapped accounts', () => {
    expect(
      normalizeCashBreakdown({
        currency: 'EGP',
        asOf: '2026-11-30',
        total: '75000',
        accounts: [
          {
            key: 'CASH',
            accountId: 'acc-1',
            code: '1010',
            name: 'Cash',
            balance: '25000',
          },
          {
            key: 'BANK',
            accountId: 'acc-2',
            code: '1020',
            name: 'Bank',
            balance: '50000',
          },
        ],
      }),
    ).toMatchObject({ total: '75000' });
    expect(normalizeCashBreakdown({ total: '1' })).toBeNull();
  });

  it('normalizes attention rows, including money rows and empty lists', () => {
    expect(
      normalizeAttention({
        rows: [
          { key: 'draft_sales_invoices', count: 3 },
          {
            key: 'overdue_receivables',
            count: 2,
            amount: '120000',
            currency: 'EGP',
          },
          { key: 'items_below_reorder', count: 5 },
        ],
      }),
    ).toMatchObject({ rows: expect.any(Array) });
    expect(normalizeAttention({ rows: [] })).toEqual({ rows: [] });
    expect(
      normalizeAttention({ rows: [{ key: 'draft_sales_invoices' }] }),
    ).toBeNull();
  });

  it('normalizes the stock snapshot with its lowest items', () => {
    expect(
      normalizeStockSnapshot({
        belowReorder: 2,
        zeroOrNegative: 1,
        lowest: [
          {
            itemId: 'item-1',
            name: 'Widget',
            sku: 'W-1',
            onHand: '2',
            reorderPoint: '10',
          },
          {
            itemId: 'item-2',
            name: 'Gadget',
            sku: null,
            onHand: '0',
            reorderPoint: '5',
          },
        ],
      }),
    ).toMatchObject({ belowReorder: 2, zeroOrNegative: 1 });
    expect(
      normalizeStockSnapshot({ belowReorder: -1, zeroOrNegative: 0, lowest: [] }),
    ).toBeNull();
  });

  it('normalizes recent activity rows, including money-less documents', () => {
    const activity = normalizeRecentActivity({
      rows: [
        {
          type: 'sales_invoice',
          id: 'inv-1',
          number: 'INV-0001',
          date: '2026-11-28',
          amount: '150000',
          currency: 'EGP',
          counterparty: 'Acme Ltd',
          postedAt: '2026-11-28T10:00:00.000Z',
        },
        {
          type: 'purchase_receipt',
          id: 'rec-1',
          number: 'REC-0001',
          date: '2026-11-27',
          amount: null,
          currency: null,
          counterparty: null,
          postedAt: '2026-11-27T09:00:00.000Z',
        },
        {
          type: 'customer_payment',
          id: 'pay-1',
          number: 'PAY-0001',
          date: '2026-11-26',
          amount: '50000',
          currency: 'EGP',
          counterparty: null,
          postedAt: '2026-11-26T08:00:00.000Z',
        },
      ],
    });
    expect(activity?.rows).toHaveLength(3);
    expect(activity?.rows[0]).toEqual({
      type: 'sales_invoice',
      id: 'inv-1',
      number: 'INV-0001',
      date: '2026-11-28',
      amount: '150000',
      currency: 'EGP',
      counterparty: 'Acme Ltd',
      postedAt: '2026-11-28T10:00:00.000Z',
    });
    expect(activity?.rows[1]?.amount).toBeNull();
    expect(
      normalizeDashboardWidgetData('recent_activity', { rows: [] }),
    ).toEqual({ rows: [] });
    expect(
      normalizeRecentActivity({
        rows: [{ type: 'sales_invoice', id: 'x' }],
      }),
    ).toBeNull();
  });
});

describe('sharePercent', () => {
  it('is exact and bounded', () => {
    expect(sharePercent('25', '100')).toBe(25);
    expect(sharePercent('1', '3')).toBe(33.33);
    expect(sharePercent('-5', '100')).toBe(0);
    expect(sharePercent('5', '0')).toBe(0);
    expect(sharePercent('9007199254740993', '9007199254740993')).toBe(100);
  });
});

describe('dashboard exact display values', () => {
  it('keeps amounts above Number.MAX_SAFE_INTEGER exact', () => {
    expect(formatDashboardMoney('9007199254740993123', 'USD', 'en')).toBe(
      '$90,071,992,547,409,931.23',
    );
  });

  it('formats currencies with zero and three minor digits', () => {
    expect(formatDashboardMoney('1234', 'JPY', 'en')).toContain('1,234');
    expect(formatDashboardMoney('1234', 'KWD', 'en')).toContain('1.234');
  });

  it('keeps negative sub-unit signs and Latin digits in Arabic', () => {
    expect(formatDashboardMoney('-1', 'USD', 'en')).toBe('-$0.01');
    const ar = formatDashboardMoney('12345', 'USD', 'ar');
    expect(ar).toContain('123.45');
    expect(ar).not.toMatch(/[٠-٩]/);
  });

  it('shows no invented percentage for a zero base', () => {
    expect(formatDashboardChange(null)).toBeNull();
    expect(formatDashboardChange('-401')).toBe('-4.01%');
    expect(formatDashboardChange('15000')).toBe('+150.00%');
    expect(formatDashboardChange('0')).toBe('0.00%');
  });

  it('rejects malformed money instead of turning it into zero', () => {
    expect(() => formatDashboardMoney('1.23', 'USD', 'en')).toThrow();
  });
});

describe('buildDashboardWidgetQuery', () => {
  it('sends range and compare, and dates only for a custom range', () => {
    expect(
      buildDashboardWidgetQuery({ range: 'this_month', compare: 'true' }),
    ).toBe('range=this_month&compare=true');
    expect(
      buildDashboardWidgetQuery({
        range: 'custom',
        compare: 'false',
        from: '2026-11-01',
        to: '2026-11-30',
      }),
    ).toBe('range=custom&compare=false&from=2026-11-01&to=2026-11-30');
    expect(
      buildDashboardWidgetQuery({ range: 'custom', compare: 'true' }),
    ).toBe('range=custom&compare=true');
  });
});
