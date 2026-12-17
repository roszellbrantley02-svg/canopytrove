import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppUiIcon } from '../icons/AppUiIcon';
import type { AppUiIconName } from '../icons/AppUiIcon';
import { colors, fontFamilies, radii, spacing } from '../theme/tokens';
import type {
  PaymentMethodId,
  PaymentMethods,
  PaymentMethodRecord,
} from '../types/storefrontBaseTypes';

type PaymentMethodsBadgeProps = {
  paymentMethods: PaymentMethods | null | undefined;
  /**
   * `inline` is a compact blue pill for card rows (under open/closed).
   * `detail` renders the full chip list with sources for the detail screen.
   */
  variant?: 'inline' | 'detail';
};

type AcceptedMethodDisplay = {
  methodId: PaymentMethodId;
  label: string;
  iconName: AppUiIconName;
  source: PaymentMethodRecord['source'];
};

const METHOD_COPY: Record<
  PaymentMethodId,
  { short: string; full: string; iconName: AppUiIconName }
> = {
  cash: { short: 'Cash', full: 'Cash', iconName: 'cash-outline' },
  debit: { short: 'Debit', full: 'Debit card', iconName: 'card-outline' },
  credit: { short: 'Credit', full: 'Credit card', iconName: 'card-outline' },
  tap_pay: {
    short: 'Tap pay',
    full: 'Apple Pay / tap to pay',
    iconName: 'phone-portrait-outline',
  },
  ach_app: { short: 'ACH app', full: 'ACH / pay-by-bank app', iconName: 'globe-outline' },
  atm_on_site: { short: 'ATM', full: 'ATM on site', iconName: 'cash-outline' },
  crypto: { short: 'Crypto', full: 'Crypto', iconName: 'sparkles-outline' },
};

/**
 * Render order for accepted methods. Keeps the badge predictable:
 * cash and debit lead because they're most common at dispensaries.
 */
const DISPLAY_ORDER: PaymentMethodId[] = [
  'cash',
  'debit',
  'tap_pay',
  'ach_app',
  'credit',
  'atm_on_site',
  'crypto',
];

function acceptedOnly(methods: PaymentMethodRecord[]): AcceptedMethodDisplay[] {
  const byId = new Map<PaymentMethodId, PaymentMethodRecord>();
  for (const record of methods) {
    byId.set(record.methodId, record);
  }
  const out: AcceptedMethodDisplay[] = [];
  for (const id of DISPLAY_ORDER) {
    const record = byId.get(id);
    if (!record || !record.accepted) continue;
    out.push({
      methodId: id,
      label: METHOD_COPY[id].short,
      iconName: METHOD_COPY[id].iconName,
      source: record.source,
    });
  }
  return out;
}

function summarizeInline(accepted: AcceptedMethodDisplay[]): string {
  if (!accepted.length) return '';
  if (accepted.length <= 2) return accepted.map((m) => m.label).join(' • ');
  return `${accepted[0].label} • ${accepted[1].label} +${accepted.length - 2}`;
}

export function PaymentMethodsBadge({
  paymentMethods,
  variant = 'inline',
}: PaymentMethodsBadgeProps) {
  const accepted = useMemo(
    () => (paymentMethods ? acceptedOnly(paymentMethods.methods) : []),
    [paymentMethods],
  );

  if (!accepted.length) return null;

  const hasOwner = Boolean(paymentMethods?.hasOwnerDeclaration);

  if (variant === 'inline') {
    const summary = summarizeInline(accepted);
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel={`Accepts: ${accepted.map((m) => m.label).join(', ')}`}
        style={styles.inlinePill}
      >
        <AppUiIcon name="cash-outline" size={12} color={colors.blue} />
        <Text style={styles.inlineText} numberOfLines={1}>
          {summary}
        </Text>
      </View>
    );
  }

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={`Accepts: ${accepted.map((m) => m.label).join(', ')}`}
      style={styles.detailCard}
    >
      <View style={styles.detailHeader}>
        <Text style={styles.detailTitle}>Accepted here</Text>
        {hasOwner ? (
          <View style={styles.ownerSourcePill}>
            <Text style={styles.ownerSourceText}>Confirmed by owner</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.chipWrap}>
        {accepted.map((method) => (
          <View
            key={method.methodId}
            style={[styles.chip, method.source === 'owner' && styles.chipOwner]}
          >
            <AppUiIcon name={method.iconName} size={12} color="#9CC8FF" />
            <Text style={styles.chipText}>{METHOD_COPY[method.methodId].full}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const BLUE_TINT_SOFT = 'rgba(77, 156, 255, 0.12)';
const BLUE_TINT_STRONG = 'rgba(77, 156, 255, 0.28)';

const styles = StyleSheet.create({
  inlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: BLUE_TINT_SOFT,
    borderColor: BLUE_TINT_STRONG,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  inlineText: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 11,
    letterSpacing: 0.3,
    color: colors.blue,
    flexShrink: 1,
  },
  detailCard: {
    backgroundColor: 'rgba(77, 156, 255, 0.09)',
    borderColor: 'rgba(77, 156, 255, 0.24)',
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.md,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  detailTitle: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 10.5,
    letterSpacing: 1.1,
    color: colors.blue,
    textTransform: 'uppercase',
  },
  ownerSourcePill: {
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
    backgroundColor: 'rgba(0, 245, 140, 0.10)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 245, 140, 0.28)',
  },
  ownerSourceText: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 10.5,
    letterSpacing: 0.3,
    color: '#8FF2C3',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(8, 14, 24, 0.55)',
    borderColor: 'rgba(77, 156, 255, 0.30)',
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipOwner: {
    borderColor: 'rgba(0, 245, 140, 0.30)',
  },
  chipText: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 12,
    color: colors.text,
  },
});
