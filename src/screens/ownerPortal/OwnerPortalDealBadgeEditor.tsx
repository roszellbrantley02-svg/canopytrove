import { colors } from '../../theme/tokens';
import React from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { HapticPressable } from '../../components/HapticPressable';
import { StorefrontRouteCard } from '../../components/StorefrontRouteCard';
import {
  clearStorefrontPromotionOverride,
  getStorefrontPromotionOverride,
  saveStorefrontPromotionOverride,
} from '../../services/storefrontPromotionOverrideService';
import type { StorefrontSummary } from '../../types/storefront';
import {
  formatStorefrontPromotionExpiry,
  getStorefrontPromotionBadges,
  getStorefrontPromotionTextFromBadges,
  MAX_STOREFRONT_PROMOTION_BADGES,
  normalizeStorefrontPromotionBadges,
} from '../../utils/storefrontPromotions';
import { ownerPortalStyles as styles } from './ownerPortalStyles';

const QUICK_BADGES = ['10% Off', '20% Off', 'Today Only', 'Fresh Drop', 'Bundle Deal'];
const ANDROID_QUICK_BADGES = [
  'Open Late',
  'New Hours',
  'Community Event',
  'Fresh Today',
  'Weekend Update',
];
const DURATION_OPTIONS = [
  { label: '2h', hours: 2 },
  { label: '6h', hours: 6 },
  { label: '12h', hours: 12 },
  { label: '24h', hours: 24 },
  { label: '72h', hours: 72 },
] as const;

type OwnerPortalDealBadgeEditorProps = {
  storefront: StorefrontSummary;
};

export function OwnerPortalDealBadgeEditor({ storefront }: OwnerPortalDealBadgeEditorProps) {
  const isAndroid = Platform.OS === 'android';
  const initialBadges = React.useMemo(
    () =>
      getStorefrontPromotionBadges({
        promotionBadges: storefront.promotionBadges,
        promotionText: storefront.promotionText,
      }),
    [storefront.promotionBadges, storefront.promotionText],
  );
  const [badges, setBadges] = React.useState<string[]>(() => initialBadges);
  const [badgeDraft, setBadgeDraft] = React.useState('');
  const [durationHours, setDurationHours] = React.useState<number>(24);
  const [customDurationInput, setCustomDurationInput] = React.useState('');
  const [expiresAt, setExpiresAt] = React.useState<string | null>(
    storefront.promotionExpiresAt ?? null,
  );
  const [statusText, setStatusText] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    let alive = true;

    void (async () => {
      const override = await getStorefrontPromotionOverride(storefront.id);
      if (!alive) {
        return;
      }

      if (!override) {
        setBadges(initialBadges);
        setExpiresAt(storefront.promotionExpiresAt ?? null);
        return;
      }

      setBadges(override.badges);
      setExpiresAt(override.expiresAt);
    })();

    return () => {
      alive = false;
    };
  }, [initialBadges, storefront.id, storefront.promotionExpiresAt]);

  const normalizedBadges = React.useMemo(
    () => normalizeStorefrontPromotionBadges(badges),
    [badges],
  );
  const previewStorefront = React.useMemo<StorefrontSummary>(
    () => ({
      ...storefront,
      promotionBadges: normalizedBadges,
      promotionText: getStorefrontPromotionTextFromBadges(normalizedBadges),
      promotionExpiresAt: expiresAt,
    }),
    [expiresAt, normalizedBadges, storefront],
  );

  const canAddBadge =
    Boolean(badgeDraft.trim()) && normalizedBadges.length < MAX_STOREFRONT_PROMOTION_BADGES;
  const quickBadges = isAndroid ? ANDROID_QUICK_BADGES : QUICK_BADGES;
  const customDurationHours = Number.parseInt(customDurationInput.trim(), 10);
  const hasCustomDuration =
    Number.isFinite(customDurationHours) && customDurationHours >= 1 && customDurationHours <= 720;

  const handleAddBadge = React.useCallback((nextBadge: string) => {
    setBadges((current) => normalizeStorefrontPromotionBadges([...current, nextBadge]));
    setBadgeDraft('');
    setStatusText(null);
  }, []);

  const handleRemoveBadge = React.useCallback((badge: string) => {
    setBadges((current) => current.filter((entry) => entry !== badge));
    setStatusText(null);
  }, []);

  const handleSave = React.useCallback(async () => {
    setIsSaving(true);
    setStatusText(null);

    try {
      const override = await saveStorefrontPromotionOverride({
        storefrontId: storefront.id,
        badges: normalizedBadges,
        durationHours,
      });
      setExpiresAt(override?.expiresAt ?? null);
      setStatusText(
        override
          ? isAndroid
            ? 'Update badges saved. Nearby, Browse, and the Updates lane will refresh with this storefront update.'
            : 'Live deal badges saved. Nearby, Browse, and the Hot Deals lane will refresh with this storefront update.'
          : isAndroid
            ? 'All update badges were cleared from this storefront.'
            : 'All live deal badges were cleared from this storefront.',
      );
    } catch (error) {
      setStatusText(
        error instanceof Error
          ? error.message
          : isAndroid
            ? 'Unable to save update badges.'
            : 'Unable to save live deal badges.',
      );
    } finally {
      setIsSaving(false);
    }
  }, [durationHours, isAndroid, normalizedBadges, storefront.id]);

  const handleClear = React.useCallback(async () => {
    setIsSaving(true);
    setStatusText(null);

    try {
      await clearStorefrontPromotionOverride(storefront.id);
      setBadges([]);
      setExpiresAt(null);
      setStatusText(
        isAndroid
          ? 'Update badges cleared from this storefront.'
          : 'Live deal badges cleared from this storefront.',
      );
    } catch (error) {
      setStatusText(
        error instanceof Error
          ? error.message
          : isAndroid
            ? 'Unable to clear update badges.'
            : 'Unable to clear live deal badges.',
      );
    } finally {
      setIsSaving(false);
    }
  }, [isAndroid, storefront.id]);

  return (
    <View style={styles.form}>
      <StorefrontRouteCard
        storefront={previewStorefront}
        variant="feature"
        primaryActionLabel="Go Now"
        secondaryActionLabel={isAndroid ? 'Website' : 'View Shop'}
        onPrimaryActionPress={() => undefined}
        onSecondaryActionPress={() => undefined}
      />

      <Text style={styles.helperText}>
        Add up to {MAX_STOREFRONT_PROMOTION_BADGES} short badges. When badges are live, this card
        can appear in the {isAndroid ? 'Updates' : 'Hot Deals'} area.{' '}
        {isAndroid
          ? 'Keep badge text informational on Android and avoid prices, discounts, or order language.'
          : 'Use the offer editor above if you want a fuller featured promotion instead.'}
      </Text>

      <View style={styles.inlineActionRow}>
        <TextInput
          value={badgeDraft}
          onChangeText={setBadgeDraft}
          placeholder={isAndroid ? 'Add a badge like Open Late' : 'Add a badge like 20% Off'}
          placeholderTextColor={colors.textSoft}
          style={[styles.input, styles.inlineInput]}
          maxLength={24}
        />
        <HapticPressable
          disabled={!canAddBadge}
          onPress={() => handleAddBadge(badgeDraft)}
          hapticType="selection"
          style={[
            styles.secondaryButton,
            styles.inlineButton,
            !canAddBadge && styles.buttonDisabled,
          ]}
        >
          <Text style={styles.secondaryButtonText}>Add Badge</Text>
        </HapticPressable>
      </View>

      <View style={styles.row}>
        {quickBadges.map((badge) => (
          <HapticPressable
            key={badge}
            disabled={normalizedBadges.length >= MAX_STOREFRONT_PROMOTION_BADGES}
            onPress={() => handleAddBadge(badge)}
            hapticType="selection"
            style={[
              styles.choiceChip,
              normalizedBadges.includes(badge) && styles.choiceChipSelected,
              normalizedBadges.length >= MAX_STOREFRONT_PROMOTION_BADGES &&
              !normalizedBadges.includes(badge)
                ? styles.buttonDisabled
                : null,
            ]}
          >
            <Text
              style={[
                styles.choiceChipText,
                normalizedBadges.includes(badge) && styles.choiceChipTextSelected,
              ]}
            >
              {badge}
            </Text>
          </HapticPressable>
        ))}
      </View>

      <View style={styles.wrapRow}>
        {normalizedBadges.length ? (
          normalizedBadges.map((badge) => (
            <HapticPressable
              key={badge}
              onPress={() => handleRemoveBadge(badge)}
              hapticType="selection"
              style={[styles.liveBadgeChip, styles.liveBadgeChipActive]}
            >
              <Text numberOfLines={1} style={styles.liveBadgeChipText}>
                {badge} x
              </Text>
            </HapticPressable>
          ))
        ) : (
          <Text style={styles.helperText}>
            {isAndroid
              ? 'No update badges yet. Add one to turn the card into a highlighted update.'
              : 'No live badges yet. Add one to turn the card into a hot deal.'}
          </Text>
        )}
      </View>

      <View style={styles.form}>
        <Text style={styles.statusLabel}>
          {isAndroid
            ? 'How long should this update stay highlighted?'
            : 'How long should this deal stay live?'}
        </Text>
        <View style={styles.row}>
          {DURATION_OPTIONS.map((option) => {
            const selected = option.hours === durationHours;
            return (
              <HapticPressable
                key={option.label}
                onPress={() => setDurationHours(option.hours)}
                hapticType="selection"
                style={[styles.choiceChip, selected && styles.choiceChipSelected]}
              >
                <Text style={[styles.choiceChipText, selected && styles.choiceChipTextSelected]}>
                  {option.label}
                </Text>
              </HapticPressable>
            );
          })}
        </View>
        <View style={styles.inlineActionRow}>
          <TextInput
            value={customDurationInput}
            onChangeText={setCustomDurationInput}
            placeholder="Custom hours"
            placeholderTextColor={colors.textSoft}
            keyboardType="number-pad"
            style={[styles.input, styles.inlineInput]}
            maxLength={3}
          />
          <HapticPressable
            disabled={!hasCustomDuration}
            onPress={() => {
              setDurationHours(customDurationHours);
              setStatusText(null);
            }}
            hapticType="selection"
            style={[
              styles.secondaryButton,
              styles.inlineButton,
              !hasCustomDuration && styles.buttonDisabled,
            ]}
          >
            <Text style={styles.secondaryButtonText}>Use Custom</Text>
          </HapticPressable>
        </View>
        <Text style={styles.helperText}>Custom duration accepts 1 to 720 hours.</Text>
      </View>

      {expiresAt ? (
        <Text style={styles.successText}>{formatStorefrontPromotionExpiry(expiresAt)}</Text>
      ) : null}
      {statusText ? <Text style={styles.helperText}>{statusText}</Text> : null}

      <View style={styles.inlineActionRow}>
        <HapticPressable
          disabled={isSaving}
          onPress={() => {
            void handleSave();
          }}
          hapticType="selection"
          style={[
            styles.primaryButton,
            styles.inlineButtonPrimary,
            isSaving && styles.buttonDisabled,
          ]}
        >
          <Text style={styles.primaryButtonText}>
            {isSaving ? 'Saving...' : isAndroid ? 'Save Update' : 'Save Deal'}
          </Text>
        </HapticPressable>
        <HapticPressable
          disabled={isSaving || normalizedBadges.length === 0}
          onPress={() => {
            void handleClear();
          }}
          hapticType="selection"
          style={[
            styles.secondaryButton,
            styles.inlineButton,
            (isSaving || normalizedBadges.length === 0) && styles.buttonDisabled,
          ]}
        >
          <Text style={styles.secondaryButtonText}>
            {isAndroid ? 'Clear Update' : 'Clear Hot Deal'}
          </Text>
        </HapticPressable>
      </View>
    </View>
  );
}
