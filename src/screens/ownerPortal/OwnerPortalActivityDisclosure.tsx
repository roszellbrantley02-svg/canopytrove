import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SectionCard } from '../../components/SectionCard';
import { AppUiIcon } from '../../icons/AppUiIcon';
import { HapticPressable } from '../../components/HapticPressable';
import { colors, radii, spacing, textStyles } from '../../theme/tokens';

/**
 * Collapsed-by-default container for the home dashboard's analytics payload
 * (ROI section + brand activity). Busy owners never have to scroll past it;
 * curious owners expand it with one tap. Keeps the triage screen short while
 * preserving every number that used to stack unconditionally on home.
 */
export function OwnerPortalActivityDisclosure({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = React.useState(false);

  return (
    <SectionCard
      title="Customer activity"
      body="Views, taps, and review numbers from the last week."
    >
      <View style={styles.disclosure}>
        <HapticPressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          accessibilityLabel={
            isOpen ? 'Hide customer activity details' : 'Show customer activity details'
          }
          onPress={() => setIsOpen((previous) => !previous)}
          hapticType="selection"
          style={styles.toggleRow}
        >
          <Text style={styles.toggleLabel}>
            {isOpen ? 'Hide details' : 'Show this week\u2019s numbers'}
          </Text>
          <AppUiIcon
            name={isOpen ? 'chevron-down' : 'chevron-forward'}
            size={16}
            color={colors.textMuted}
          />
        </HapticPressable>
        {isOpen ? <View style={styles.disclosureContent}>{children}</View> : null}
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  disclosure: {
    gap: spacing.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    borderRadius: radii.sm - 2,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    paddingHorizontal: spacing.md,
  },
  toggleLabel: {
    ...textStyles.bodyStrong,
    color: colors.text,
    fontSize: 13,
  },
  disclosureContent: {
    gap: spacing.lg,
  },
});
