import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HapticPressable, triggerHapticFeedback } from '../components/HapticPressable';
import { IconPuck } from '../components/IconPuck';
import { SectionCard } from '../components/SectionCard';
import { colors, radii, spacing, textStyles } from '../theme/tokens';
import { useMusicPlayer } from './MusicPlayerContext';

/** Premium iOS-style toggle — matches the Settings screen's switch. */
function MusicSwitch({
  value,
  disabled,
  onValueChange,
}: {
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <HapticPressable
      accessibilityRole="switch"
      accessibilityLabel="Background music"
      accessibilityState={{ checked: value, disabled }}
      onPress={() => {
        if (disabled) return;
        triggerHapticFeedback('selection');
        onValueChange(!value);
      }}
      enableScale={false}
      hitSlop={12}
      style={[styles.switchTrack, value && styles.switchTrackOn]}
    >
      <View style={[styles.switchThumb, value && styles.switchThumbOn]} />
    </HapticPressable>
  );
}

/**
 * Profile-screen row that lets any visitor (guest, member, or owner) turn
 * background music on or off.
 *
 * Owners see the row too, but the switch is disabled with an explanatory
 * note — music is automatically silenced while they're signed in as a
 * business account (music is a customer-experience feature).
 */
export function MusicToggleRow() {
  const { isMusicEnabled, isSuppressed, suppressionReason, setMusicEnabled } = useMusicPlayer();

  const description = (() => {
    if (suppressionReason === 'owner-signed-in') {
      return 'Background music is paused while you\u2019re signed in as an owner so the business workspace stays quiet.';
    }
    if (isMusicEnabled) {
      return 'Soft background music plays while you explore the app \u2014 including during navigation.';
    }
    return 'Background music is off. Turn it on to hear soft tracks while you browse.';
  })();

  const isActive = isMusicEnabled && !isSuppressed;

  const handleToggle = React.useCallback(() => {
    if (isSuppressed) {
      return;
    }
    setMusicEnabled(!isMusicEnabled);
  }, [isSuppressed, isMusicEnabled, setMusicEnabled]);

  return (
    <SectionCard
      title="Background music"
      body="Off by default. Your choice sticks between sessions."
      iconName="sparkles-outline"
      badgeLabel="Ambient"
      tone="primary"
    >
      <View style={styles.row}>
        <HapticPressable
          hapticType="selection"
          onPress={handleToggle}
          disabled={isSuppressed}
          enableScale={false}
          style={({ pressed }) => [styles.copyPress, pressed && !isSuppressed && styles.pressed]}
        >
          <IconPuck
            iconName={isActive ? 'sparkles' : 'sparkles-outline'}
            tone={isActive ? colors.primary : undefined}
            iconColor={isActive ? colors.accent : colors.textMuted}
            size={42}
            iconSize={20}
            glow={isActive}
          />
          <View style={styles.copy}>
            <Text style={[styles.title, isActive && styles.titleActive]}>
              {isSuppressed ? 'Music paused' : isMusicEnabled ? 'Music on' : 'Music off'}
            </Text>
            <Text style={styles.body}>{description}</Text>
          </View>
        </HapticPressable>
        <MusicSwitch
          value={!isSuppressed && isMusicEnabled}
          disabled={isSuppressed}
          onValueChange={(next) => setMusicEnabled(next)}
        />
      </View>
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md + 2,
    paddingVertical: spacing.sm,
    width: '100%',
  },
  copyPress: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md + 2,
  },
  pressed: {
    opacity: 0.8,
  },
  copy: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    ...textStyles.bodyStrong,
    color: colors.text,
  },
  titleActive: {
    color: colors.accent,
  },
  body: {
    ...textStyles.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  switchTrack: {
    width: 52,
    height: 31,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    justifyContent: 'center',
    paddingHorizontal: 3,
    flexShrink: 0,
  },
  switchTrackOn: {
    backgroundColor: 'rgba(0, 245, 140, 0.28)',
    borderColor: 'rgba(0, 245, 140, 0.55)',
  },
  switchThumb: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: colors.textSoft,
    shadowColor: colors.shadow,
    shadowOpacity: 0.4,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  switchThumbOn: {
    backgroundColor: colors.accent,
    transform: [{ translateX: 21 }],
    shadowColor: colors.primary,
    shadowOpacity: 0.55,
  },
});