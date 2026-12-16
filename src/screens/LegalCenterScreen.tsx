import React from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { CustomerStateCard } from '../components/CustomerStateCard';
import { HapticPressable } from '../components/HapticPressable';
import { MotionInView } from '../components/MotionInView';
import { ScreenShell } from '../components/ScreenShell';
import { SectionCard } from '../components/SectionCard';
import { withScreenErrorBoundary } from '../components/withScreenErrorBoundary';
import {
  accountDeletionDisclosureText,
  communityGuidelines,
  legalConfig,
  legalDocumentLinks,
  legalSupportLinks,
  locationDisclosureText,
  moderationPolicyNotes,
  privacyPolicySections,
} from '../config/legal';
import {
  clearBlockedCommunityAuthors,
  getCommunitySafetyState,
  initializeCommunitySafetyState,
  subscribeToCommunitySafetyState,
  unblockCommunityAuthor,
} from '../services/communitySafetyService';
import { customerSupportStyles as styles } from './customerSupport/customerSupportStyles';

function LegalCenterScreenInner() {
  const [communitySafetyState, setCommunitySafetyState] = React.useState(() =>
    getCommunitySafetyState(),
  );

  React.useEffect(() => {
    let alive = true;

    void initializeCommunitySafetyState().then((state) => {
      if (alive) {
        setCommunitySafetyState(state);
      }
    });
    const unsubscribe = subscribeToCommunitySafetyState((state) => {
      if (alive) {
        setCommunitySafetyState(state);
      }
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const refreshBlockedAuthors = React.useCallback(() => {
    setCommunitySafetyState(getCommunitySafetyState());
  }, []);

  const openExternalLink = React.useCallback((url: string | null) => {
    if (!url) {
      return;
    }

    if (Platform.OS === 'web') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      void Linking.openURL(url);
    }
  }, []);

  const openSupportEmail = React.useCallback(() => {
    if (Platform.OS === 'web') {
      window.open(legalConfig.supportEmailUrl, '_blank', 'noopener,noreferrer');
    } else {
      void Linking.openURL(legalConfig.supportEmailUrl);
    }
  }, []);

  return (
    <ScreenShell
      eyebrow="Legal"
      title="Privacy and safety."
      subtitle="How Canopy Trove handles your data, what keeps the community safe, and how you stay in control of your account."
      headerPill="Legal"
    >
      <MotionInView delay={120}>
        <SectionCard
          title="Legal documents"
          body="Full versions of everything summarized here, plus a direct line to support."
        >
          <View style={styles.form}>
            {legalDocumentLinks.map((link) => (
              <View key={link.key} style={styles.resultCard}>
                <Text style={styles.resultTitle}>{link.label}</Text>
                <Text style={styles.helperText}>{link.description}</Text>
                {link.url ? (
                  <HapticPressable
                    onPress={() => openExternalLink(link.url)}
                    style={styles.secondaryButton}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${link.label}`}
                    accessibilityHint="Opens the full document in a browser."
                  >
                    <Text style={styles.secondaryButtonText}>Read {link.label}</Text>
                  </HapticPressable>
                ) : null}
              </View>
            ))}
          </View>
        </SectionCard>
      </MotionInView>

      <MotionInView delay={180}>
        <SectionCard
          title="Privacy policy summary"
          body="The essentials of how Canopy Trove handles your data. Read the full privacy policy any time."
        >
          <View style={styles.list}>
            {privacyPolicySections.map((section) => (
              <View key={section.title} style={styles.resultCard}>
                <Text style={styles.resultTitle}>{section.title}</Text>
                <Text style={styles.helperText}>{section.body}</Text>
              </View>
            ))}
          </View>
        </SectionCard>
      </MotionInView>

      <MotionInView delay={240}>
        <SectionCard
          title="Community guidelines"
          body="Canopy Trove reviews should stay useful, lawful, and safe for everyone."
        >
          <View style={styles.list}>
            {communityGuidelines.map((line) => (
              <Text key={line} style={styles.helperText}>{`\u2022 ${line}`}</Text>
            ))}
          </View>
        </SectionCard>
      </MotionInView>

      <MotionInView delay={300}>
        <SectionCard
          title="Moderation and reporting"
          body="These are the current moderation controls and review expectations inside Canopy Trove."
        >
          <View style={styles.list}>
            {moderationPolicyNotes.map((line) => (
              <Text key={line} style={styles.helperText}>{`\u2022 ${line}`}</Text>
            ))}
          </View>
        </SectionCard>
      </MotionInView>

      <MotionInView delay={360}>
        <SectionCard title="Location disclosure" body={locationDisclosureText} />
      </MotionInView>

      <MotionInView delay={420}>
        <SectionCard title="Account deletion" body={accountDeletionDisclosureText} />
      </MotionInView>

      <MotionInView delay={480}>
        <SectionCard
          title="Blocked review authors"
          body={
            communitySafetyState.blockedReviewAuthors.length
              ? 'Blocked authors are hidden from their matching storefront review sections on this account.'
              : 'No review authors are blocked right now.'
          }
        >
          <View style={styles.list}>
            {communitySafetyState.blockedReviewAuthors.length === 0 ? (
              <CustomerStateCard
                title="No blocked review authors"
                body="Your review feed is currently showing every author normally. If you block someone later, their reviews will be hidden on that storefront for this account."
                tone="success"
                iconName="shield-checkmark-outline"
                eyebrow="Safety state"
              />
            ) : null}
            {communitySafetyState.blockedReviewAuthors.map((blockedAuthor) => (
              <View
                key={`${blockedAuthor.storefrontId}:${blockedAuthor.authorId}`}
                style={styles.resultCard}
              >
                <Text style={styles.resultMeta}>Blocked author</Text>
                <Text style={styles.resultTitle}>{blockedAuthor.authorId}</Text>
                <Text style={styles.helperText}>
                  {blockedAuthor.storefrontName?.trim()
                    ? `Storefront: ${blockedAuthor.storefrontName}`
                    : `Storefront ID: ${blockedAuthor.storefrontId}`}
                </Text>
                <HapticPressable
                  onPress={() => {
                    void unblockCommunityAuthor({
                      storefrontId: blockedAuthor.storefrontId,
                      authorId: blockedAuthor.authorId,
                    }).then(refreshBlockedAuthors);
                  }}
                  style={styles.secondaryButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Unblock ${blockedAuthor.authorId}`}
                  accessibilityHint="Unblocks this author so their reviews are visible again on that storefront."
                >
                  <Text style={styles.secondaryButtonText}>Unblock</Text>
                </HapticPressable>
              </View>
            ))}
            {communitySafetyState.blockedReviewAuthors.length ? (
              <HapticPressable
                onPress={() => {
                  void clearBlockedCommunityAuthors().then(refreshBlockedAuthors);
                }}
                style={styles.secondaryButton}
                accessibilityRole="button"
                accessibilityLabel="Clear block list"
                accessibilityHint="Unblocks all authors to see their reviews again."
              >
                <Text style={styles.secondaryButtonText}>Clear Block List</Text>
              </HapticPressable>
            ) : null}
          </View>
        </SectionCard>
      </MotionInView>

      <MotionInView delay={540}>
        <SectionCard
          title="Support and more"
          body="Reach a human, or jump to the rest of our public pages."
        >
          <View style={styles.form}>
            <HapticPressable
              onPress={openSupportEmail}
              style={styles.primaryButton}
              accessibilityRole="button"
              accessibilityLabel="Email support"
              accessibilityHint="Opens an email compose window to contact support."
            >
              <Text style={styles.primaryButtonText}>Email Support</Text>
            </HapticPressable>
            {legalSupportLinks.map((link) =>
              link.url ? (
                <HapticPressable
                  key={link.key}
                  onPress={() => openExternalLink(link.url)}
                  style={styles.secondaryButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${link.label}`}
                  accessibilityHint="Opens the page in a browser."
                >
                  <Text style={styles.secondaryButtonText}>{`Open ${link.label}`}</Text>
                </HapticPressable>
              ) : null,
            )}
          </View>
        </SectionCard>
      </MotionInView>
    </ScreenShell>
  );
}

export const LegalCenterScreen = withScreenErrorBoundary(
  LegalCenterScreenInner,
  'legal-center-screen',
);
