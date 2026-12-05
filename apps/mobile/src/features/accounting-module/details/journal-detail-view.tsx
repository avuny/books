/**
 * Pure journal entry detail view. Receives already-translated `copy`,
 * already-formatted amounts and account names from its container.
 * Lines show the account name resolved from the chart (the DTO carries
 * only `accountId`); an unresolvable account shows its id, never a
 * guessed name.
 */
import { FlatList, Text, View } from 'react-native';
import {
  Button,
  Card,
  Dialog,
  ListRow,
  StatusBadge,
  getStatusTone,
} from '../../../design-system';

export interface JournalDetailLine {
  id: string;
  accountName: string;
  description: string | null;
  /** Formatted line amount, prefixed with the debit/credit label. */
  amount: string;
}

export interface JournalDetailCopy {
  backLabel: string;
  dateLabel: string;
  descriptionLabel: string;
  sourceLabel: string;
  totalDebitLabel: string;
  totalCreditLabel: string;
  linesTitle: string;
  postLabel: string;
  reverseLabel: string;
  postingLabel: string;
  reversingLabel: string;
  reversalOfLabel: string;
  reversedByLabel: string;
  postedAtLabel: string;
  unknownLabel: string;
  actionErrorLabel: string;
  postConfirmTitle: string;
  postConfirmDescription: string;
  reverseConfirmTitle: string;
  reverseConfirmDescription: string;
  dialogConfirmLabel: string;
  dialogCancelLabel: string;
}

export interface JournalDetailViewProps {
  copy: JournalDetailCopy;
  entryNumber: string;
  date: string;
  description: string | null;
  status: string;
  statusLabel: string;
  sourceLabel: string | null;
  totalDebit: string;
  totalCredit: string;
  lines: JournalDetailLine[];
  reversalOfNumber: string | null;
  reversedByNumber: string | null;
  postedAt: string | null;
  canPost: boolean;
  canReverse: boolean;
  isPosting: boolean;
  isReversing: boolean;
  actionError: string | null;
  postConfirmOpen: boolean;
  onPostConfirmOpenChange: (open: boolean) => void;
  reverseConfirmOpen: boolean;
  onReverseConfirmOpenChange: (open: boolean) => void;
  onBack: () => void;
  onPost: () => void;
  onReverse: () => void;
}

export function JournalDetailView({
  copy,
  entryNumber,
  date,
  description,
  status,
  statusLabel,
  sourceLabel,
  totalDebit,
  totalCredit,
  lines,
  reversalOfNumber,
  reversedByNumber,
  postedAt,
  canPost,
  canReverse,
  isPosting,
  isReversing,
  actionError,
  postConfirmOpen,
  onPostConfirmOpenChange,
  reverseConfirmOpen,
  onReverseConfirmOpenChange,
  onBack,
  onPost,
  onReverse,
}: JournalDetailViewProps) {
  return (
    <View className="flex-1 gap-4">
      <Button label={copy.backLabel} variant="ghost" size="sm" onPress={onBack} />
      <Card>
        <View className="gap-1">
          <View className="flex-row items-center gap-2">
            <Text className="text-lg font-semibold text-foreground">
              {entryNumber}
            </Text>
            <StatusBadge
              status={status}
              label={statusLabel}
              tone={getStatusTone(status)}
            />
          </View>
          <Text className="text-sm text-muted-foreground">
            {copy.dateLabel}: {date}
          </Text>
          {description ? (
            <Text className="text-sm text-foreground">
              {copy.descriptionLabel}: {description}
            </Text>
          ) : null}
          {sourceLabel ? (
            <Text className="text-sm text-muted-foreground">
              {copy.sourceLabel}: {sourceLabel}
            </Text>
          ) : null}
          {reversalOfNumber ? (
            <Text className="text-sm text-muted-foreground">
              {copy.reversalOfLabel}: {reversalOfNumber}
            </Text>
          ) : null}
          {reversedByNumber ? (
            <Text className="text-sm text-muted-foreground">
              {copy.reversedByLabel}: {reversedByNumber}
            </Text>
          ) : null}
          {postedAt ? (
            <Text className="text-sm text-muted-foreground">
              {copy.postedAtLabel}: {postedAt.slice(0, 10)}
            </Text>
          ) : null}
          <Text className="text-base font-semibold text-foreground">
            {copy.totalDebitLabel}: {totalDebit}
          </Text>
          <Text className="text-base font-semibold text-foreground">
            {copy.totalCreditLabel}: {totalCredit}
          </Text>
        </View>
      </Card>

      {actionError ? (
        <Text className="text-sm text-destructive">
          {copy.actionErrorLabel}: {actionError}
        </Text>
      ) : null}

      <View className="flex-row gap-3">
        {canPost ? (
          <Button
            label={isPosting ? copy.postingLabel : copy.postLabel}
            loading={isPosting}
            disabled={isReversing}
            onPress={() => onPostConfirmOpenChange(true)}
          />
        ) : null}
        {canReverse ? (
          <Button
            label={isReversing ? copy.reversingLabel : copy.reverseLabel}
            variant="secondary"
            loading={isReversing}
            disabled={isPosting}
            onPress={() => onReverseConfirmOpenChange(true)}
          />
        ) : null}
      </View>

      <Dialog
        visible={postConfirmOpen}
        title={copy.postConfirmTitle}
        description={copy.postConfirmDescription}
        confirmLabel={copy.dialogConfirmLabel}
        cancelLabel={copy.dialogCancelLabel}
        onConfirm={() => {
          onPostConfirmOpenChange(false);
          onPost();
        }}
        onCancel={() => onPostConfirmOpenChange(false)}
        loading={isPosting}
      />
      <Dialog
        visible={reverseConfirmOpen}
        title={copy.reverseConfirmTitle}
        description={copy.reverseConfirmDescription}
        confirmLabel={copy.dialogConfirmLabel}
        cancelLabel={copy.dialogCancelLabel}
        onConfirm={() => {
          onReverseConfirmOpenChange(false);
          onReverse();
        }}
        onCancel={() => onReverseConfirmOpenChange(false)}
        loading={isReversing}
        destructive
      />

      <View className="gap-2">
        <Text className="text-base font-semibold text-foreground">
          {copy.linesTitle}
        </Text>
        <FlatList
          data={lines}
          keyExtractor={(line) => line.id}
          renderItem={({ item: line }) => (
            <ListRow
              title={line.accountName}
              subtitle={line.description ?? copy.unknownLabel}
              value={line.amount}
              testID={`journal-line-${line.id}`}
            />
          )}
        />
      </View>
    </View>
  );
}
