import React from 'react';
import { Platform, Text, View } from 'react-native';
import { colors } from '../theme/tokens';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { HapticPressable } from '../components/HapticPressable';
import { MotionInView } from '../components/MotionInView';
import { ScreenShell } from '../components/ScreenShell';
import { SectionCard } from '../components/SectionCard';
import { withScreenErrorBoundary } from '../components/withScreenErrorBoundary';
import { AppUiIcon } from '../icons/AppUiIcon';
import { IconPuck } from '../components/IconPuck';
import { useStorefrontProfileController } from '../context/StorefrontController';
import { useOwnerPortalAccessState } from '../hooks/useOwnerPortalAccessState';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { OwnerPortalHeroPanel } from './ownerPortal/OwnerPortalHeroPanel';
import { OwnerPortalStageList } from './ownerPortal/OwnerPortalStageList';
import { ownerPortalStyles as styles } from './ownerPortal/ownerPortalStyles';

const OWNER_WORKSPACE_FEATURES = [
  'Claim and manage your dispensary listing',
  'Submit business and identity approval details',
  'Reply to reviews and monitor reports fast',
  Platform.OS === 'android'
    ? 'Schedule owner updates with follower alerts and performance results'
    : 'Schedule live deals with follower alerts and performance results',
  Platform.OS === 'android'
    ? 'Update website links, storefront photos, and listing details'
    : 'Update menu links, storefront photos, and listing details',
  'Manage business plans and owner-only features',
];

const ONBOARDING_STEPS = ['Access', 'Account', 'Business Details', 'Claim Listing', 'Verification'];

function OwnerPortalAccessScreenInner() {
  const isAndroid = Platform.OS === 'android';
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { authSession } = useStorefrontProfileController();
  const { accessState, isCheckingAccess } = useOwnerPortalAccessState(authSession);
  const accessLabel = !accessState.enabled
    ? 'Open'
    : isCheckingAccess
      ? 'Checking'
      : accessState.allowlisted
        ? 'Approved'
        : 'Invite required';
  const accessBody = accessState.enabled
    ? 'Business access is reviewed before it is approved.'
    : 'Owner access is currently open.';
  const accountLabel = authSession.status === 'authenticated' ? 'Signed in' : 'Not signed in';
  const summaryTiles = [
    {
      label: 'Access',
      value: accessLabel,
      body: '',
    },
    {
      label: 'Account',
      value: accountLabel,
      body: '',
    },
  ];

  return (
    <ScreenShell
      eyebrow="Owner Portal"
      title="Owner access"
      subtitle="Sign in to manage a licensed storefront from one private business space."
      headerPill="Business"
      showHero={false}
    >
      <MotionInView delay={70}>
        <OwnerPortalHeroPanel
          kicker="Owner access"
          title="Open the private business side of the app."
          body={
            isAndroid
              ? 'This is where storefront owners handle photos, reviews, updates, and business setup.'
              : 'This is where storefront owners handle photos, reviews, offers, and business setup.'
          }
          metrics={summaryTiles}
          steps={ONBOARDING_STEPS}
          activeStepIndex={0}
        />
      </MotionInView>

      <MotionInView delay={120}>
        <SectionCard title="Access status" body={accessBody}>
          <View
            style={[
              styles.statusPanel,
              accessState.allowlisted ? styles.statusPanelSuccess : styles.statusPanelWarm,
            ]}
          >
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Account</Text>
              <Text style={styles.statusValue}>{accountLabel}</Text>
            </View>
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Current email</Text>
              <Text style={styles.statusValue}>{authSession.email ?? 'Not signed in'}</Text>
            </View>
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Access</Text>
              <Text style={styles.statusValue}>{accessLabel}</Text>
            </View>
            {isCheckingAccess ? (
              <Text style={styles.helperText}>
                Checking whether this signed-in account already has owner access.
              </Text>
            ) : null}
            <View style={styles.portalHeroMetaRow}>
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>
                  {accessState.enabled ? 'Approved access' : 'Owner access open'}
                </Text>
              </View>
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>
                  {authSession.email ?? 'Email will appear after sign-in'}
                </Text>
              </View>
            </View>
          </View>
        </SectionCard>
      </MotionInView>

      <MotionInView delay={180}>
        <SectionCard
          title="Claim your shop"
          body="The fastest way in: find your shop, set up an account, and we'll call the shop's listed phone with a code to verify."
        >
          <View style={styles.actionGrid}>
            <View style={[styles.ctaPanel, styles.onboardingInfoCardSuccess]}>
              <View style={styles.splitHeaderRow}>
                <View style={styles.splitHeaderCopy}>
                  <Text style={styles.sectionEyebrow}>Quick claim — about 60 seconds</Text>
                  <Text style={styles.splitHeaderTitle}>
                    Find your shop and verify in one screen
                  </Text>
                </View>
                <IconPuck
                iconName="storefront-outline"
                tone={colors.primary}
                size={36}
                iconSize={18}
              />
              </View>
              <HapticPressable
                onPress={() => navigation.navigate('OwnerPortalQuickClaim')}
                hapticType="selection"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Claim My Shop</Text>
              </HapticPressable>
              <Text style={styles.helperText}>
                We'll call the phone Google has listed for your shop. Pick up, hear a 6-digit code,
                type it in. Done.
              </Text>
            </View>

            <View style={styles.ctaPanel}>
              <View style={styles.splitHeaderRow}>
                <View style={styles.splitHeaderCopy}>
                  <Text style={styles.sectionEyebrow}>Already have an account</Text>
                  <Text style={styles.splitHeaderTitle}>Sign in to your business workspace</Text>
                </View>
                <IconPuck
                iconName="lock-closed-outline"
                tone={colors.gold}
                size={36}
                iconSize={18}
              />
              </View>
              <HapticPressable
                onPress={() => navigation.navigate('OwnerPortalSignIn')}
                hapticType="selection"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Sign In</Text>
              </HapticPressable>
              <HapticPressable
                onPress={() => navigation.navigate('OwnerPortalSignUp')}
                hapticType="selection"
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>More signup options</Text>
              </HapticPressable>
              <Text style={styles.helperText}>
                Sign-up flow with separate business-detail and verification steps for multi-location
                operators.
              </Text>
            </View>
          </View>
        </SectionCard>
      </MotionInView>

      <MotionInView delay={220}>
        <SectionCard
          title="Getting started"
          body="These are the main steps before you start managing the storefront."
        >
          <OwnerPortalStageList
            items={[
              {
                label: 'Sign in with the real business account',
                body: 'Use the business email tied to the storefront.',
                tone: authSession.status === 'authenticated' ? 'complete' : 'current',
              },
              {
                label: 'Finish the business profile',
                body: 'Add your business name and company details.',
                tone: authSession.status === 'authenticated' ? 'current' : 'pending',
              },
              {
                label: 'Claim and verify the storefront',
                body: 'Connect the storefront and finish approval.',
                tone: 'pending',
              },
              {
                label: 'Start managing the storefront',
                body: isAndroid
                  ? 'Open photos, reviews, updates, and billing.'
                  : 'Open photos, reviews, offers, and billing.',
                tone: 'pending',
              },
            ]}
          />
        </SectionCard>
      </MotionInView>

      <MotionInView delay={260}>
        <SectionCard title="What you can do here">
          <View style={styles.actionGrid}>
            {OWNER_WORKSPACE_FEATURES.map((feature) => (
              <View key={feature} style={styles.actionTile}>
                <Text style={styles.actionTileMeta}>Business feature</Text>
                <Text style={styles.actionTileTitle}>{feature}</Text>
              </View>
            ))}
          </View>
        </SectionCard>
      </MotionInView>

      {authSession.status === 'authenticated' && accessState.allowlisted && !isCheckingAccess ? (
        <MotionInView delay={300}>
          <SectionCard title="Business dashboard" body="Your account is approved.">
            <View style={[styles.ctaPanel, styles.onboardingInfoCardSuccess]}>
              <Text style={styles.splitHeaderTitle}>Your business side is ready</Text>
              <HapticPressable
                onPress={() => navigation.navigate('OwnerPortalHome')}
                hapticType="selection"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Open Business Dashboard</Text>
              </HapticPressable>
            </View>
          </SectionCard>
        </MotionInView>
      ) : null}
    </ScreenShell>
  );
}

export const OwnerPortalAccessScreen = withScreenErrorBoundary(
  OwnerPortalAccessScreenInner,
  'owner-portal-access-screen',
);
