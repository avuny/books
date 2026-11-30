export declare const inventoryAdjustmentTranslationsEn: {
    errors: {
        INVENTORY_ADJUSTMENT_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_NOT_EDITABLE: string;
        INVENTORY_ADJUSTMENT_NOT_DELETABLE: string;
        INVENTORY_ADJUSTMENT_ALREADY_CONFIRMED: string;
        INVENTORY_ADJUSTMENT_ALREADY_CANCELLED: string;
        INVENTORY_ADJUSTMENT_CANNOT_CANCEL_CONFIRMED: string;
        INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_PHYSICAL: string;
        INVENTORY_ADJUSTMENT_REASON_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_REASON_INACTIVE: string;
        INVENTORY_ADJUSTMENT_NO_LINES: string;
        INVENTORY_ADJUSTMENT_TOO_MANY_LINES: string;
        INVENTORY_ADJUSTMENT_DUPLICATE_LINES: string;
        INVENTORY_ADJUSTMENT_NO_DIFFERENCE: string;
        INVENTORY_ADJUSTMENT_COST_REQUIRED: string;
        INVENTORY_ADJUSTMENT_DIRECTION_MISMATCH: string;
        INVENTORY_ADJUSTMENT_LOCATION_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_LOCATION_NOT_IN_WAREHOUSE: string;
        INVENTORY_ADJUSTMENT_LOCATION_NOT_STOCKABLE: string;
        INVENTORY_ADJUSTMENT_LOCATION_BLOCKED: string;
        INVENTORY_ADJUSTMENT_ITEM_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_ITEM_INACTIVE: string;
        INVENTORY_ADJUSTMENT_ITEM_NOT_STOCKED: string;
        INVENTORY_ADJUSTMENT_UNIT_NOT_IN_COLLECTION: string;
        INVENTORY_ADJUSTMENT_BATCH_REQUIRED: string;
        INVENTORY_ADJUSTMENT_BATCH_NOT_TRACKED: string;
        INVENTORY_ADJUSTMENT_BATCH_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_STALE_COUNT: string;
        INVENTORY_ADJUSTMENT_INSUFFICIENT_STOCK: string;
        INVENTORY_ADJUSTMENT_RESERVATION_VIOLATION: string;
        INVENTORY_ADJUSTMENT_NUMBER_TAKEN: string;
        INVENTORY_ADJUSTMENT_COST_NOT_DETERMINABLE: string;
        INVENTORY_ADJUSTMENT_JOURNAL_FAILED: string;
    };
    labels: {
        status: {
            DRAFT: string;
            CONFIRMED: string;
            CANCELLED: string;
        };
        direction: {
            INCREASE: string;
            DECREASE: string;
            BOTH: string;
        };
        reasons: {
            COUNT_SHORTAGE: string;
            COUNT_SURPLUS: string;
            DAMAGE: string;
            THEFT: string;
            EXPIRED: string;
            FOUND_STOCK: string;
            OTHER: string;
        };
    };
    msgs: {
        INVENTORY_ADJUSTMENT_CREATED: string;
        INVENTORY_ADJUSTMENT_UPDATED: string;
        INVENTORY_ADJUSTMENT_DELETED: string;
        INVENTORY_ADJUSTMENT_CONFIRMED: string;
        INVENTORY_ADJUSTMENT_CANCELLED: string;
    };
    list: {
        title: string;
        description: string;
        newButton: string;
    };
    create: {
        title: string;
        description: string;
        saveDraft: string;
        confirm: string;
    };
    update: {
        title: string;
        description: string;
    };
    fields: {
        number: string;
        referenceNumber: string;
        date: string;
        warehouse: string;
        direction: string;
        reason: string;
        description: string;
        status: string;
        item: string;
        location: string;
        unit: string;
        batch: string;
        systemQuantity: string;
        countedQuantity: string;
        difference: string;
        baseQuantity: string;
        notes: string;
    };
    actions: {
        view: string;
        edit: string;
        delete: string;
        confirm: string;
        confirmTitle: string;
        confirmDescription: string;
        cancelDialog: string;
        cancel: string;
        cancelTitle: string;
        cancelDescription: string;
        back: string;
        backToList: string;
        addLine: string;
        removeLine: string;
    };
    type: {
        adjustment: string;
    };
    table: {
        number: string;
        date: string;
        warehouse: string;
        reason: string;
        items: string;
        status: string;
        createdAt: string;
    };
    empty: {
        title: string;
        description: string;
    };
    delete: {
        title: string;
        message: string;
    };
    details: {
        title: string;
        overview: string;
        documentInfo: string;
        auditInfo: string;
        stockMovement: string;
        journalEntry: string;
        confirmedBy: string;
        confirmedAt: string;
        createdBy: string;
        createdAt: string;
        linesSummary: string;
        totalLines: string;
        increases: string;
        decreases: string;
        noChange: string;
        netDifference: string;
        pendingPosting: string;
        noItems: string;
    };
    pagination: {
        showing: string;
    };
};
export declare const inventoryAdjustmentTranslationsAr: {
    errors: {
        INVENTORY_ADJUSTMENT_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_NOT_EDITABLE: string;
        INVENTORY_ADJUSTMENT_NOT_DELETABLE: string;
        INVENTORY_ADJUSTMENT_ALREADY_CONFIRMED: string;
        INVENTORY_ADJUSTMENT_ALREADY_CANCELLED: string;
        INVENTORY_ADJUSTMENT_CANNOT_CANCEL_CONFIRMED: string;
        INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_WAREHOUSE_NOT_PHYSICAL: string;
        INVENTORY_ADJUSTMENT_REASON_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_REASON_INACTIVE: string;
        INVENTORY_ADJUSTMENT_NO_LINES: string;
        INVENTORY_ADJUSTMENT_TOO_MANY_LINES: string;
        INVENTORY_ADJUSTMENT_DUPLICATE_LINES: string;
        INVENTORY_ADJUSTMENT_NO_DIFFERENCE: string;
        INVENTORY_ADJUSTMENT_COST_REQUIRED: string;
        INVENTORY_ADJUSTMENT_DIRECTION_MISMATCH: string;
        INVENTORY_ADJUSTMENT_LOCATION_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_LOCATION_NOT_IN_WAREHOUSE: string;
        INVENTORY_ADJUSTMENT_LOCATION_NOT_STOCKABLE: string;
        INVENTORY_ADJUSTMENT_LOCATION_BLOCKED: string;
        INVENTORY_ADJUSTMENT_ITEM_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_ITEM_INACTIVE: string;
        INVENTORY_ADJUSTMENT_ITEM_NOT_STOCKED: string;
        INVENTORY_ADJUSTMENT_UNIT_NOT_IN_COLLECTION: string;
        INVENTORY_ADJUSTMENT_BATCH_REQUIRED: string;
        INVENTORY_ADJUSTMENT_BATCH_NOT_TRACKED: string;
        INVENTORY_ADJUSTMENT_BATCH_NOT_FOUND: string;
        INVENTORY_ADJUSTMENT_STALE_COUNT: string;
        INVENTORY_ADJUSTMENT_INSUFFICIENT_STOCK: string;
        INVENTORY_ADJUSTMENT_RESERVATION_VIOLATION: string;
        INVENTORY_ADJUSTMENT_NUMBER_TAKEN: string;
        INVENTORY_ADJUSTMENT_COST_NOT_DETERMINABLE: string;
        INVENTORY_ADJUSTMENT_JOURNAL_FAILED: string;
    };
    labels: {
        status: {
            DRAFT: string;
            CONFIRMED: string;
            CANCELLED: string;
        };
        direction: {
            INCREASE: string;
            DECREASE: string;
            BOTH: string;
        };
        reasons: {
            COUNT_SHORTAGE: string;
            COUNT_SURPLUS: string;
            DAMAGE: string;
            THEFT: string;
            EXPIRED: string;
            FOUND_STOCK: string;
            OTHER: string;
        };
    };
    msgs: {
        INVENTORY_ADJUSTMENT_CREATED: string;
        INVENTORY_ADJUSTMENT_UPDATED: string;
        INVENTORY_ADJUSTMENT_DELETED: string;
        INVENTORY_ADJUSTMENT_CONFIRMED: string;
        INVENTORY_ADJUSTMENT_CANCELLED: string;
    };
    list: {
        title: string;
        description: string;
        newButton: string;
    };
    create: {
        title: string;
        description: string;
        saveDraft: string;
        confirm: string;
    };
    update: {
        title: string;
        description: string;
    };
    fields: {
        number: string;
        referenceNumber: string;
        date: string;
        warehouse: string;
        direction: string;
        reason: string;
        description: string;
        status: string;
        item: string;
        location: string;
        unit: string;
        batch: string;
        systemQuantity: string;
        countedQuantity: string;
        difference: string;
        baseQuantity: string;
        notes: string;
    };
    actions: {
        view: string;
        edit: string;
        delete: string;
        confirm: string;
        confirmTitle: string;
        confirmDescription: string;
        cancelDialog: string;
        cancel: string;
        cancelTitle: string;
        cancelDescription: string;
        back: string;
        backToList: string;
        addLine: string;
        removeLine: string;
    };
    type: {
        adjustment: string;
    };
    table: {
        number: string;
        date: string;
        warehouse: string;
        reason: string;
        items: string;
        status: string;
        createdAt: string;
    };
    empty: {
        title: string;
        description: string;
    };
    delete: {
        title: string;
        message: string;
    };
    details: {
        title: string;
        overview: string;
        documentInfo: string;
        auditInfo: string;
        stockMovement: string;
        journalEntry: string;
        confirmedBy: string;
        confirmedAt: string;
        createdBy: string;
        createdAt: string;
        linesSummary: string;
        totalLines: string;
        increases: string;
        decreases: string;
        noChange: string;
        netDifference: string;
        pendingPosting: string;
        noItems: string;
    };
    pagination: {
        showing: string;
    };
};
//# sourceMappingURL=index.d.ts.map