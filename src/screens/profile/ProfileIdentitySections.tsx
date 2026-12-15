import React from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AppIconStatCard } from '../../components/AppIconStatCard';
import { LevelRingAvatar } from '../../components/LevelRingAvatar';
import { SectionCard } from '../../components/SectionCard';
import {
  BadgeIcon,
  FireIcon,
  LocationPinIcon,
  ReviewIcon,
  StarIcon,
  TrophyIcon,
} from '../../icons/AppIcons';
import { AppUiIcon } from '../../icons/AppUiIcon';
import { brand } from '../../config/brand';
import { colors, spacing, textStyles } from '../../theme/tokens';
import type { AppProfile } from '../../types/storefront';
import type { UsernameChangeRequestResponse } from '../../services/storefrontBackendService';
import { styles } from './profileStyles';

export function ProfileHeroCard({
  appProfile,
  displayName,
  profileInitials,
  rank,
  visitedCount,
  joinedDays,
  level,
  levelTitle,
  levelProgress,
  isStartingGuestSession,
  authSessionStatus,
  onOpenLeaderboard,
  onStartGuestSession,
  avatarUri,
  isSavingAvatar,
  onEditAvatar,
}: {
  appProfile: AppProfile | null;
  displayName: string;
  profileInitials: string;
  rank: number;
  visitedCount: number;
  joinedDays: number;
  level: number;
  levelTitle: string;
  levelProgress: { progress: number; pointsToNext: number };
  isStartingGuestSession: boolean;
  authSessionStatus: string;
  onOpenLeaderboard: () => void;
  onStartGuestSession: () => void;
  /** Member avatar photo (data URI or hosted image). */
  avatarUri?: string | null;
  isSavingAvatar?: boolean;
  /** Opens the avatar picker. When omitted, no edit pip is rendered. */
  onEditAvatar?: () => void;
}) {
  const heroMetaParts = [
    rank > 0 ? `Standing #${rank}` : null,
    `${visitedCount} ${visitedCount === 1 ? 'storefront' : 'storefronts'} visited`,
    `${joinedDays} ${joinedDays === 1 ? 'day' : 'days'} on ${brand.productName}`,
  ].filter(Boolean) as string[];

  // Defense-in-depth signed-in detection.
  //
  // Background: there's a known race condition where appProfile.kind can stay
  // 'anonymous' for a few hundred ms (or longer if the canonical-profile
  // network sync hits a transient error) AFTER Firebase Auth has already
  // signaled authenticated. Other surfaces in the app correctly key off
  // authSessionStatus; this hero card was the outlier — it keyed only off
  // appProfile.kind, so a signed-in user could see the "Guest access" badge.
  //
  // Treat the user as authenticated if EITHER signal says so. The profile
  // model's optimistic flip + canonical reconcile usually catches up within
  // milliseconds, but this guard ensures the user never sees the wrong label
  // even when the profile sync is in-flight or failed silently.
  const isAuthenticated =
    authSessionStatus === 'authenticated' || appProfile?.kind === 'authenticated';
  const heroHighlights = [
    { label: 'Standing', value: rank > 0 ? `#${rank}` : 'New' },
    { label: 'Visited', value: String(visitedCount) },
    { label: 'Member for', value: joinedDays > 0 ? `${joinedDays}d` : 'Today' },
  ];

  return (
    <LinearGradient
      colors={['rgba(17, 31, 38, 0.98)', 'rgba(8, 14, 19, 0.94)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.heroCard}
    >
      <View pointerEvents="none" style={styles.heroGlow} />
      <View style={styles.heroTopRow}>
        <View>
          <LevelRingAvatar
            initials={profileInitials}
            level={level}
            progress={levelProgress.progress}
            size={96}
            imageUri={avatarUri ?? null}
          />
          {onEditAvatar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={avatarUri ? 'Change profile photo' : 'Add profile photo'}
              accessibilityHint="Opens the photo picker for your profile avatar."
              disabled={isSavingAvatar}
              onPress={onEditAvatar}
              style={({ pressed }) => [
                styles.avatarEditPip,
                (pressed || isSavingAvatar) && { opacity: 0.7 },
              ]}
            >
              {isSavingAvatar ? (
                <ActivityIndicator size="small" color={colors.backgroundDeep} />
              ) : (
                <AppUiIcon name="camera-outline" size={13} color={colors.backgroundDeep} />
              )}
            </Pressable>
          ) : null}
        </View>
        <View style={styles.heroBody}>
          <View style={styles.heroTitleRow}>
            <View style={styles.heroKickerRow}>
              <Text style={styles.heroKicker}>
                {isAuthenticated ? 'Member profile' : 'Guest access'}
              </Text>
              <View style={styles.heroMiniChip}>
                <Text style={styles.heroMiniChipText}>{levelTitle}</Text>
              </View>
            </View>
            <Text
              style={styles.heroName}
              numberOfLines={2}
              ellipsizeMode="tail"
              maxFontSizeMultiplier={1.15}
            >
              {displayName}
            </Text>
            <View style={styles.heroBadge}>
              <AppUiIcon
                name={isAuthenticated ? 'shield-checkmark' : 'person-circle-outline'}
                size={12}
                color={colors.primary}
              />
              <Text style={styles.heroBadgeText}>
                {isAuthenticated ? 'Verified member' : 'Guest access'}
              </Text>
            </View>
          </View>
          <Text style={styles.heroMeta} numberOfLines={2} ellipsizeMode="tail">
            {heroMetaParts.join(' · ')}
          </Text>
        </View>
      </View>

      <View style={styles.heroHighlightGrid}>
        {heroHighlights.map((item) => (
          <View key={item.label} style={styles.heroHighlightCard}>
            <Text style={styles.heroHighlightValue}>{item.value}</Text>
            <Text style={styles.heroHighlightLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.progressBlock}>
        <View style={styles.progressHeader}>
          <Text style={styles.progressTitle}>{`Level ${level}`}</Text>
          <Text style={styles.progressSubtitle}>{levelTitle}</Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.max(6, levelProgress.progress * 100)}%` },
            ]}
          />
        </View>
        <Text style={styles.progressCaption}>
          {levelProgress.pointsToNext > 0
            ? `${levelProgress.pointsToNext} activity points to level ${level + 1}`
            : 'At the top of this level'}
        </Text>
      </View>

      <View style={styles.heroActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open progress"
          accessibilityHint="Opens your leaderboard and progress view."
          onPress={onOpenLeaderboard}
          style={styles.primaryButton}
        >
          <AppUiIcon name="stats-chart-outline" size={16} color={colors.backgroundDeep} />
          <Text style={styles.primaryButtonText}>Open Progress</Text>
        </Pressable>
        {authSessionStatus === 'signed-out' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Browse as guest"
            accessibilityHint="Starts guest access for browsing without a member account."
            disabled={isStartingGuestSession}
            onPress={onStartGuestSession}
            style={[styles.secondaryButton, isStartingGuestSession && styles.buttonDisabled]}
          >
            {isStartingGuestSession ? (
              <ActivityIndicator size="small" color={colors.text} />
            ) : (
              <AppUiIcon name="person-add-outline" size={16} color={colors.text} />
            )}
            <Text style={styles.secondaryButtonText}>
              {isStartingGuestSession ? 'Starting...' : 'Browse as Guest'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </LinearGradient>
  );
}

export function ProfileAccountSection({
  displayNameInput,
  profileActionStatus,
  authSessionStatus,
  memberEmail,
  ownerPortalEnabled,
  onSignOut,
  onOpenMemberSignIn,
  onOpenMemberSignUp,
  onOpenOwnerSignIn,
}: {
  displayNameInput: string;
  profileActionStatus: string | null;
  authSessionStatus: string;
  memberEmail: string | null;
  ownerPortalEnabled: boolean;
  onSignOut: () => void;
  onOpenMemberSignIn: () => void;
  onOpenMemberSignUp: () => void;
  onOpenOwnerSignIn: () => void;
}) {
  const isMemberAuthenticated = authSessionStatus === 'authenticated';
  const isGuestSession = authSessionStatus === 'anonymous';
  const accountTitle = isMemberAuthenticated
    ? 'Member account is active'
    : isGuestSession
      ? 'Guest access is active'
      : 'No member account is connected';
  const accountBody =
    isMemberAuthenticated && memberEmail
      ? 'A private sign-in email is connected to this profile. It is not shown on reviews.'
      : isGuestSession
        ? 'You are browsing with guest access. Connect a member account to keep your history.'
        : 'Sign in to keep your history, reviews, and saved storefronts together.';

  return (
    <SectionCard title="Account" body="Manage your sign-in and member account.">
      <View style={styles.previewCard}>
        <View style={styles.previewCardHeader}>
          <View style={styles.progressText}>
            <Text style={styles.previewCardTitle}>{accountTitle}</Text>
            <Text style={styles.previewCardBody}>{accountBody}</Text>
          </View>
          <View style={styles.heroBadge}>
            <AppUiIcon
              name={
                isMemberAuthenticated
                  ? 'shield-checkmark'
                  : isGuestSession
                    ? 'person-circle-outline'
                    : 'log-in-outline'
              }
              size={12}
              color={colors.primary}
            />
            <Text style={styles.heroBadgeText}>
              {isMemberAuthenticated ? 'Member' : isGuestSession ? 'Guest' : 'Signed out'}
            </Text>
          </View>
        </View>
        <View style={styles.accountSnapshotGrid}>
          <View style={styles.accountSnapshotCard}>
            <Text style={styles.accountSnapshotValue}>
              {isMemberAuthenticated ? 'Member' : isGuestSession ? 'Guest' : 'Offline'}
            </Text>
            <Text style={styles.accountSnapshotLabel}>Session</Text>
            <Text style={styles.accountSnapshotBody}>
              {isMemberAuthenticated
                ? 'Activity synced to this account.'
                : isGuestSession
                  ? 'Connect an account to save activity.'
                  : 'Sign in to sync history.'}
            </Text>
          </View>
          <View style={styles.accountSnapshotCard}>
            <Text style={styles.accountSnapshotValue} numberOfLines={1} ellipsizeMode="tail">
              {displayNameInput.trim() ? displayNameInput.trim() : 'Not set'}
            </Text>
            <Text style={styles.accountSnapshotLabel}>Public name</Text>
            <Text style={styles.accountSnapshotBody}>Shown on your reviews.</Text>
          </View>
          <View style={styles.accountSnapshotCard}>
            <Text style={styles.accountSnapshotValue}>
              {ownerPortalEnabled ? 'Available' : 'Locked'}
            </Text>
            <Text style={styles.accountSnapshotLabel}>Business portal</Text>
            <Text style={styles.accountSnapshotBody}>
              {ownerPortalEnabled ? 'Sign in to connect your business.' : 'Not enabled.'}
            </Text>
          </View>
        </View>
      </View>

      {memberEmail ? (
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Private sign-in email</Text>
          <Text style={styles.fieldHint}>Hidden from your public profile and reviews.</Text>
        </View>
      ) : null}

      <View style={styles.heroActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isMemberAuthenticated ? 'Switch member account' : 'Member sign in'}
          accessibilityHint="Opens the member sign-in flow."
          onPress={onOpenMemberSignIn}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>
            {isMemberAuthenticated ? 'Switch Member Account' : 'Member Sign In'}
          </Text>
        </Pressable>
        {!isMemberAuthenticated ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create member account"
            accessibilityHint="Opens the member account sign-up flow."
            onPress={onOpenMemberSignUp}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Create Account</Text>
          </Pressable>
        ) : null}
        {ownerPortalEnabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Owner sign in"
            accessibilityHint="Opens the owner portal sign-in flow."
            onPress={onOpenOwnerSignIn}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Owner Sign In</Text>
          </Pressable>
        ) : null}
      </View>

      {authSessionStatus === 'anonymous' || authSessionStatus === 'authenticated' ? (
        <View style={styles.heroActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            accessibilityHint="Signs out of the current member session."
            onPress={onSignOut}
            style={styles.secondaryButton}
          >
            <AppUiIcon name="log-out-outline" size={16} color={colors.text} />
            <Text style={styles.secondaryButtonText}>Sign Out</Text>
          </Pressable>
        </View>
      ) : null}

      {profileActionStatus ? (
        <Text style={styles.environmentNote}>{profileActionStatus}</Text>
      ) : null}
    </SectionCard>
  );
}

export function UsernameRequestSection({
  displayNameInput,
  onChangeDisplayNameInput,
  pendingRequest,
  isSubmitting,
  isLoadingPending,
  statusMessage,
  onSubmit,
}: {
  displayNameInput: string;
  onChangeDisplayNameInput: (value: string) => void;
  pendingRequest: UsernameChangeRequestResponse | null;
  isSubmitting: boolean;
  isLoadingPending: boolean;
  statusMessage: string | null;
  onSubmit: () => void;
}) {
  const trimmed = displayNameInput.trim();
  const canSubmit = trimmed.length >= 2 && trimmed.length <= 30 && !isSubmitting && !pendingRequest;

  return (
    <SectionCard title="Username" body="Request a custom username for your profile.">
      {isLoadingPending ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : pendingRequest ? (
        <View style={styles.previewCard}>
          <View style={styles.previewCardHeader}>
            <View style={styles.progressText}>
              <Text style={styles.previewCardTitle}>Request pending</Text>
              <Text style={styles.previewCardBody}>
                Your request to change your username to "{pendingRequest.requestedDisplayName}" is
                being reviewed.
              </Text>
            </View>
            <View style={styles.heroBadge}>
              <AppUiIcon name="time-outline" size={12} color={colors.warning} />
              <Text style={[styles.heroBadgeText, { color: colors.warning }]}>Pending</Text>
            </View>
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          <TextInput
            value={displayNameInput}
            onChangeText={onChangeDisplayNameInput}
            placeholder="Enter your desired username"
            placeholderTextColor={colors.textMuted}
            maxLength={30}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.displayNameInput}
          />
          <Text style={{ ...textStyles.caption, color: colors.textMuted }}>
            {trimmed.length}/30 characters. Username changes require approval.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Request username change"
            disabled={!canSubmit}
            onPress={onSubmit}
            style={({ pressed }) => [
              styles.primaryButton,
              !canSubmit && styles.buttonDisabled,
              pressed && canSubmit && { opacity: 0.7 },
            ]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={colors.backgroundDeep} />
            ) : (
              <Text style={styles.primaryButtonText}>Request Username Change</Text>
            )}
          </Pressable>
        </View>
      )}
      {statusMessage ? <Text style={styles.environmentNote}>{statusMessage}</Text> : null}
    </SectionCard>
  );
}

export function ProfileStatsSection({
  totalPoints,
  badgeCount,
  totalReviews,
  totalHelpfulVotes,
  dispensariesVisited,
  currentStreak,
}: {
  totalPoints: number;
  badgeCount: number;
  totalReviews: number;
  totalHelpfulVotes: number;
  dispensariesVisited: number;
  currentStreak: number;
}) {
  const statCards = [
    { label: 'Activity', value: String(totalPoints), icon: TrophyIcon, tone: colors.primary },
    { label: 'Milestones', value: String(badgeCount), icon: BadgeIcon, tone: colors.cyan },
    { label: 'Reviews', value: String(totalReviews), icon: ReviewIcon, tone: colors.warning },
    { label: 'Helpful', value: String(totalHelpfulVotes), icon: StarIcon, tone: colors.accent },
    {
      label: 'Visited',
      value: String(dispensariesVisited),
      icon: LocationPinIcon,
      tone: colors.blue,
    },
    { label: 'Streak', value: String(currentStreak), icon: FireIcon, tone: colors.danger },
  ] as const;

  return (
    <SectionCard title="Profile stats" body="">
      <View style={styles.infoGrid}>
        {statCards.map((card) => (
          <AppIconStatCard
            key={card.label}
            label={card.label}
            value={card.value}
            icon={card.icon}
            tone={card.tone}
          />
        ))}
      </View>
    </SectionCard>
  );
}
