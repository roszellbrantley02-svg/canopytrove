import React from 'react';
import { Platform, Text, View } from 'react-native';
import { ownerPortalStyles as styles } from './ownerPortalStyles';

/**
 * Compact status strip at the top of the owner dashboard. This used to be a
 * full hero card with two paragraphs of copy and three metric tiles — all of
 * which duplicated the Customer activity disclosure below it. Kept to one
 * line of context plus the account status chips so the triage screen opens
 * with "what needs me" rather than marketing copy.
 */
export function OwnerPortalHomeHero({
  preview,
  chips,
}: {
  preview: boolean;
  chips: string[];
}) {
  const isAndroid = Platform.OS === 'android';

  return (
    <View style={styles.portalHeroCard}>
      <View style={styles.portalHeroGlow} />
      <Text style={styles.portalHeroKicker}>Business profile</Text>
      <Text numberOfLines={2} style={styles.portalHeroTitle}>
        {preview
          ? 'Preview how your owner space reads before you publish anything live.'
          : isAndroid
            ? 'Reviews, updates, hours, and billing for your storefront — what needs you today shows up below.'
            : 'Reviews, offers, hours, and billing for your storefront — what needs you today shows up below.'}
      </Text>
      <View style={styles.portalHeroMetaRow}>
        {chips.map((chip) => (
          <View key={chip} style={styles.metaChip}>
            <Text style={styles.metaChipText}>{chip}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}