import React from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { AppUiIcon } from '../icons/AppUiIcon';
import { MotionInView } from '../components/MotionInView';
import { ScreenShell } from '../components/ScreenShell';
import { withScreenErrorBoundary } from '../components/withScreenErrorBoundary';
import { IconPuck } from '../components/IconPuck';
import { HapticPressable, triggerHapticFeedback } from '../components/HapticPressable';
import { colors, radii, spacing, textStyles, motion } from '../theme/tokens';
import { useStorefrontProfileController } from '../context/StorefrontController';
import { useMemberEmailSubscription } from '../hooks/useMemberEmailSubscription';
import {
  getCommunitySafetyState,
  subscribeToCommunitySafetyState,
} from '../services/communitySafetyService';
import { legalConfig } from '../config/legal';
import { getSafePublicDisplayName } from '../utils/publicIdentity';
import Constants from 'expo-constants';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import type { AppUiIconName } from '../icons/AppUiIcon';

type SettingsRowProps = {
  icon: AppUiIconName;
  title: string;
  subtitle?: string;
  value?: string | boolean;
  onPress?: () => void;
  onToggle?: (value: boolean) => void;
  isLoading?: boolean;
  isDanger?: boolean;
  isLast?: boolean;
  tone?: string;
};

/** Premium iOS-style toggle used by every settings switch. */
function PremiumSwitch({
  value,
  disabled,
  onValueChange,
  label,
}: {
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <HapticPressable
      accessibilityRole="switch"
      accessibilityLabel={label}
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

function SettingsRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  onToggle,
  isLoading = false,
  isDanger = false,
  isLast = false,
  tone,
}: SettingsRowProps) {
  const isToggle = typeof value === 'boolean';
  const rowStyle = [styles.row, isLast && styles.rowLast];
  const effectiveTone = isDanger ? colors.danger : (tone ?? colors.accent);

  const accessory = isToggle ? (
    <PremiumSwitch
      value={value as boolean}
      disabled={isLoading}
      onValueChange={(next) => onToggle?.(next)}
      label={title}
    />
  ) : value ? (
    <View style={styles.rowAccessory}>
      <Text
        style={[styles.rowValue, isDanger && styles.rowValueDanger]}
        numberOfLines={1}
        ellipsizeMode="middle"
      >
        {String(value)}
      </Text>
      {onPress ? (
        <View style={styles.chevronPuck}>
          <RowChevron />
        </View>
      ) : null}
    </View>
  ) : onPress ? (
    <View style={styles.chevronPuck}>
      <RowChevron />
    </View>
  ) : null;

  const content = (
    <>
      <IconPuck
        iconName={icon}
        tone={effectiveTone}
        iconColor={isDanger ? colors.danger : effectiveTone}
        size={42}
        iconSize={20}
        glow={!isDanger && !isToggle}
      />

      <View style={styles.rowContent}>
        <Text style={[styles.rowTitle, isDanger && styles.rowTitleDanger]}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>

      {accessory}
    </>
  );

  if (onPress) {
    return (
      <HapticPressable
        onPress={onPress}
        disabled={isLoading}
        hapticType="selection"
        enableScale={false}
        style={({ pressed }) => [rowStyle, pressed && styles.rowPressed]}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={subtitle}
      >
        {content}
      </HapticPressable>
    );
  }

  return (
    <View style={rowStyle} accessible accessibilityLabel={title} accessibilityHint={subtitle}>
      {content}
    </View>
  );
}

/** Small chevron glyph in a glass puck — the row's "tap me" affordance. */
function RowChevron() {
  return (
    <AppUiIcon name="chevron-forward" size={14} color={colors.textSoft} />
  );
}

type SectionGroupProps = {
  title: string;
  tone: string;
  icon: AppUiIconName;
  children: React.ReactNode;
};

/**
 * Grouped settings block: a glass container with a tone-washed header strip,
 * a gradient IconPuck for the group, and hairline-divided rows inside.
 */
function SectionGroup({ title, tone, icon, children }: SectionGroupProps) {
  return (
    <View style={styles.sectionGroup}>
      <View style={styles.sectionHeaderRow}>
        <IconPuck iconName={icon} tone={tone} size={30} iconSize={15} />
        <Text style={[styles.sectionHeader, { color: tone }]}>{title}</Text>
        <View style={[styles.sectionRule, { backgroundColor: `${tone}2E` }]} />
      </View>
      <LinearGradient
        colors={['rgba(23, 31, 38, 0.92)', 'rgba(13, 19, 25, 0.96)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.rowsContainer, { borderColor: `${tone}24` }]}
      >
        <View
          pointerEvents="none"
          style={[styles.containerGlow, { backgroundColor: `${tone}14` }]}
        />
        {children}
      </LinearGradient>
    </View>
  );
}

function SettingsScreenInner() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { authSession, signOutSession } = useStorefrontProfileController();
  const emailSubscription = useMemberEmailSubscription(authSession);
  const [communitySafetyState, setCommunitySafetyState] = React.useState(() =>
    getCommunitySafetyState(),
  );

  // Refresh community safety state on screen focus
  React.useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      setCommunitySafetyState(getCommunitySafetyState());
    });
    const unsubscribeCommunitySafety = subscribeToCommunitySafetyState((state) => {
      setCommunitySafetyState(state);
    });
    return () => {
      unsubscribe();
      unsubscribeCommunitySafety();
    };
  }, [navigation]);

  const isAuthenticated = authSession.status === 'authenticated';
  const memberEmail = authSession.email;
  const memberDisplayName = getSafePublicDisplayName(authSession.displayName, 'member');
  const emailSubscribed = emailSubscription.status.subscribed;
  const isLoadingEmailSubscription = emailSubscription.isLoading;
  const hasAcceptedGuidelines = Boolean(communitySafetyState.acceptedGuidelinesVersion);
  const blockedAuthorCount = communitySafetyState.blockedReviewAuthors.length;
  const supportEmail = legalConfig.supportEmail;
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  const handleSignOut = React.useCallback(() => {
    void signOutSession();
  }, [signOutSession]);

  // Open a mailto: URL gracefully. On iOS without a configured Mail account
  // (or Android without any email handler), Linking.openURL throws "Unable
  // to open URL: mailto:..." — previously bubbled to Sentry as Bug Reports
  // even though it's a routine "user has no email app" condition. Now we
  // probe with canOpenURL first and show the support address in an alert
  // dialog the user can long-press to copy.
  const openMailtoOrFallback = React.useCallback(
    async (url: string) => {
      if (Platform.OS === 'web') {
        window.location.href = url;
        return;
      }
      try {
        const canOpen = await Linking.canOpenURL(url);
        if (canOpen) {
          await Linking.openURL(url);
          return;
        }
      } catch {
        // canOpenURL itself can throw on some Android versions if no
        // handler is registered for the scheme — fall through to the
        // alert path below.
      }
      Alert.alert(
        'Email app not available',
        `No email app is configured on this device. You can reach us at:\n\n${supportEmail}\n\nLong-press the address above to copy it.`,
        [{ text: 'OK' }],
      );
    },
    [supportEmail],
  );

  const handleReportBug = React.useCallback(() => {
    const subject = encodeURIComponent('Bug Report — Canopy Trove');
    const body = encodeURIComponent(
      [
        '',
        '--- Please describe the issue below ---',
        '',
        '',
        '',
        '--- Device info (auto-filled) ---',
        `App version: ${appVersion}`,
        `Platform: ${Platform.OS}`,
        `Authenticated: ${isAuthenticated ? 'Yes' : 'No'}`,
        `Date: ${new Date().toISOString()}`,
      ].join('\n'),
    );
    void openMailtoOrFallback(`mailto:${supportEmail}?subject=${subject}&body=${body}`);
  }, [appVersion, isAuthenticated, supportEmail, openMailtoOrFallback]);

  const handleContactSupport = React.useCallback(() => {
    const subject = encodeURIComponent('Support Request — Canopy Trove');
    void openMailtoOrFallback(`mailto:${supportEmail}?subject=${subject}`);
  }, [supportEmail, openMailtoOrFallback]);

  const handleSubscribeEmail = React.useCallback(() => {
    void emailSubscription.subscribe();
  }, [emailSubscription]);

  const handleUnsubscribeEmail = React.useCallback(() => {
    void emailSubscription.unsubscribe();
  }, [emailSubscription]);

  return (
    <ScreenShell
      eyebrow="Account"
      title="Settings"
      subtitle="Manage your preferences and account information."
      showHero
      showTopBar
    >
      <MotionInView
        delay={motion.sectionStagger}
        distance={motion.revealDistance}
        duration={motion.standard}
      >
        <SectionGroup title="Account" tone={colors.primary} icon="person-circle-outline">
          {isAuthenticated ? (
            <SettingsRow
              icon="id-card-outline"
              title="Member account active"
              subtitle={`Signed in as ${memberDisplayName}. Sign out here if you need to switch to an owner account.`}
              tone={colors.accent}
            />
          ) : null}

          <SettingsRow
            icon="mail-open-outline"
            title="Email"
            value={memberEmail || 'Not signed in'}
            tone={colors.cyan}
          />

          <SettingsRow
            icon={isAuthenticated ? 'log-out-outline' : 'log-in-outline'}
            title={isAuthenticated ? 'Sign out' : 'Sign in'}
            onPress={
              isAuthenticated ? handleSignOut : () => navigation.navigate('CanopyTroveSignIn')
            }
            isDanger={isAuthenticated}
            tone={colors.primary}
            isLast={!isAuthenticated}
          />

          {isAuthenticated ? (
            <SettingsRow
              icon="trash-outline"
              title="Delete account"
              subtitle="Start permanent account deletion"
              onPress={() => navigation.navigate('DeleteAccount')}
              isDanger
              isLast
            />
          ) : null}
        </SectionGroup>
      </MotionInView>

      {isAuthenticated && (
        <MotionInView
          delay={motion.sectionStagger + 40}
          distance={motion.revealDistance}
          duration={motion.standard}
        >
          <SectionGroup title="Notifications" tone={colors.gold} icon="notifications-outline">
            <SettingsRow
              icon="mail-open-outline"
              title="Email updates"
              subtitle="Welcome notes and product news"
              value={emailSubscribed}
              onToggle={emailSubscribed ? handleUnsubscribeEmail : handleSubscribeEmail}
              isLoading={isLoadingEmailSubscription}
              tone={colors.gold}
              isLast
            />
          </SectionGroup>
        </MotionInView>
      )}

      <MotionInView
        delay={motion.sectionStagger + 80}
        distance={motion.revealDistance}
        duration={motion.standard}
      >
        <SectionGroup title="Safety & Privacy" tone={colors.blue} icon="shield-checkmark-outline">
          <SettingsRow
            icon="document-text-outline"
            title="Community guidelines"
            subtitle={hasAcceptedGuidelines ? 'You have accepted the latest version' : undefined}
            value={hasAcceptedGuidelines ? 'Accepted' : 'Review required'}
            tone={colors.blue}
          />

          <SettingsRow
            icon="eye-off-outline"
            title="Blocked authors"
            subtitle={
              blockedAuthorCount > 0
                ? `${blockedAuthorCount} ${blockedAuthorCount === 1 ? 'author' : 'authors'} hidden from your reviews`
                : undefined
            }
            value={String(blockedAuthorCount)}
            tone={colors.purple}
          />

          <SettingsRow
            icon="bug-outline"
            title="Report a bug"
            subtitle="Describe what went wrong and we'll look into it"
            onPress={handleReportBug}
            tone={colors.gold}
          />

          <SettingsRow
            icon="help-buoy-outline"
            title="Contact support"
            value={supportEmail}
            onPress={handleContactSupport}
            tone={colors.cyan}
            isLast
          />
        </SectionGroup>
      </MotionInView>

      <MotionInView
        delay={motion.sectionStagger + 120}
        distance={motion.revealDistance}
        duration={motion.standard}
      >
        <SectionGroup title="About" tone={colors.accent} icon="information-circle-outline">
          <SettingsRow
            icon="document-text-outline"
            title="Legal Center"
            onPress={() => navigation.navigate('LegalCenter')}
            tone={colors.goldSoft}
          />

          <SettingsRow
            icon="trash-outline"
            title="Delete account"
            subtitle="Start permanent account deletion"
            onPress={() => navigation.navigate('DeleteAccount')}
            isDanger
          />

          <SettingsRow
            icon="information-circle-outline"
            title="App version"
            value={appVersion}
            tone={colors.textSoft}
            isLast
          />
        </SectionGroup>
      </MotionInView>
    </ScreenShell>
  );
}

export const SettingsScreen = withScreenErrorBoundary(SettingsScreenInner, 'settings-screen');

const styles = StyleSheet.create({
  sectionGroup: {
    gap: spacing.sm + 2,
    marginBottom: spacing.lg,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.xs,
  },
  sectionHeader: {
    ...textStyles.labelCaps,
    letterSpacing: 1.4,
    fontWeight: '800',
    fontSize: 12,
  },
  sectionRule: {
    flex: 1,
    height: 1,
    borderRadius: radii.pill,
  },
  rowsContainer: {
    borderRadius: radii.xl,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: colors.shadow,
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  containerGlow: {
    position: 'absolute',
    top: -64,
    right: -32,
    width: 160,
    height: 160,
    borderRadius: 80,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSoft,
    gap: spacing.md + 2,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowPressed: {
    backgroundColor: 'rgba(255, 251, 247, 0.04)',
  },
  rowContent: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    ...textStyles.bodyStrong,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  rowTitleDanger: {
    color: colors.danger,
  },
  rowSubtitle: {
    ...textStyles.caption,
    color: colors.textMuted,
    fontSize: 12.5,
    lineHeight: 18,
  },
  rowAccessory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  rowValue: {
    ...textStyles.caption,
    color: colors.textSoft,
    fontSize: 13.5,
    textAlign: 'right',
    maxWidth: 170,
  },
  rowValueDanger: {
    color: colors.danger,
  },
  chevronPuck: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: colors.borderSoft,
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