import React from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputInstance } from 'react-native';
import { HapticPressable } from './HapticPressable';
import { AppUiIcon } from '../icons/AppUiIcon';
import { SearchGlyphIconV4c as SearchGlyphIcon } from '../icons/ProvidedGlyphIconsV4c';
import type { BrowseSuggestion } from '../hooks/useBrowseSuggestions';
import { colors, radii, spacing, typography } from '../theme/tokens';

type SearchFieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  onSubmitEditing?: () => void;
  isActive?: boolean;
  testID?: string;
  /** Optional autocomplete suggestions rendered below the input shell. */
  suggestions?: BrowseSuggestion[];
};

function SearchFieldComponent({
  value,
  onChangeText,
  placeholder,
  onSubmitEditing,
  isActive,
  testID,
  suggestions = [],
}: SearchFieldProps) {
  const inputRef = React.useRef<TextInputInstance>(null);

  const handleSubmitEditing = React.useCallback(() => {
    Keyboard.dismiss();
    inputRef.current?.blur();
    onSubmitEditing?.();
  }, [onSubmitEditing]);

  // Suggestions only show while the field has focus and text in it. Tapping a
  // suggestion dismisses the keyboard so the results list is visible at once.
  const trimmedValue = value.trim();
  const showSuggestions = suggestions.length > 0 && trimmedValue.length >= 2;

  return (
    <View testID={testID} style={styles.wrapper}>
      <View style={[styles.shell, isActive && styles.shellActive]}>
        <SearchGlyphIcon size={18} />
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={handleSubmitEditing}
          placeholder={placeholder}
          placeholderTextColor={colors.textSoft}
          style={styles.input}
          selectionColor={colors.primary}
          returnKeyType="search"
          accessibilityLabel="Search"
          accessibilityHint={`Enter search term, ${placeholder.toLowerCase()}`}
        />
        {value.trim() ? (
          <HapticPressable
            hapticType="selection"
            onPress={() => onChangeText('')}
            style={styles.clearButton}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            accessibilityHint="Clears the current search query."
            hitSlop={{ top: 9, bottom: 9, left: 9, right: 9 }}
          >
            <AppUiIcon name="close" size={14} color={colors.text} />
          </HapticPressable>
        ) : null}
      </View>

      {showSuggestions ? (
        <View style={styles.suggestionPanel} accessibilityLabel="Search suggestions">
          {suggestions.map((suggestion) => (
            <Pressable
              key={suggestion.id}
              onPress={() => {
                Keyboard.dismiss();
                inputRef.current?.blur();
                onChangeText(suggestion.label);
              }}
              style={({ pressed }) => [
                styles.suggestionRow,
                pressed && styles.suggestionRowPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                suggestion.detail ? `${suggestion.label}, ${suggestion.detail}` : suggestion.label
              }
            >
              <AppUiIcon name="search-outline" size={14} color={colors.textSoft} />
              <Text style={styles.suggestionLabel} numberOfLines={1}>
                {suggestion.label}
              </Text>
              {suggestion.detail ? (
                <Text style={styles.suggestionDetail} numberOfLines={1}>
                  {suggestion.detail}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export const SearchField = React.memo(SearchFieldComponent);

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  suggestionPanel: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    backgroundColor: 'rgba(10, 16, 21, 0.94)',
    paddingVertical: spacing.xs,
    shadowColor: colors.shadow,
    shadowOpacity: 0.24,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
    overflow: 'hidden',
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 44,
    paddingHorizontal: spacing.lg,
  },
  suggestionRowPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  suggestionLabel: {
    flexShrink: 1,
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '700',
  },
  suggestionDetail: {
    marginLeft: 'auto',
    paddingLeft: spacing.md,
    maxWidth: '38%',
    color: colors.textSoft,
    fontSize: typography.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  shell: {
    minHeight: 54,
    borderRadius: 20,
    backgroundColor: colors.surfaceGlassStrong,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    shadowColor: colors.shadow,
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  shellActive: {
    borderColor: 'rgba(245, 200, 106, 0.42)',
    backgroundColor: 'rgba(245, 200, 106, 0.08)',
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '600',
    paddingVertical: spacing.md,
  },
  clearButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
