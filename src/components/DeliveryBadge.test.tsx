/**
 * DeliveryBadge is both a passive trust pill AND (when wired with onPress)
 * the tap target that opens a shop's order/delivery site. This test pins
 * both modes plus the stopPropagation contract the route card relies on.
 *
 * Uses react-test-renderer (the repo's working component-test pattern —
 * @testing-library/react-native's dist trips the vitest node environment).
 */
import React from 'react';
import type { ReactTestRenderer } from 'react-test-renderer';
import { act, create } from 'react-test-renderer';
import { describe, expect, it, vi } from 'vitest';

const pressablePress = vi.hoisted(() => ({
  current: null as null | ((event: { stopPropagation: () => void }) => void),
}));

function HostView(props: { children?: React.ReactNode; [key: string]: unknown }) {
  return React.createElement('View', props, props.children as never);
}

function HostText(props: { children?: React.ReactNode }) {
  return React.createElement(HostView, null, props.children as never);
}

function HostPressable(props: {
  children?: React.ReactNode;
  onPress?: (event: { stopPropagation: () => void }) => void;
  accessibilityRole?: string;
  accessibilityLabel?: string;
  [key: string]: unknown;
}) {
  pressablePress.current = props.onPress ?? null;
  const children =
    typeof props.children === 'function'
      ? (props.children as (state: { pressed: boolean }) => React.ReactNode)({
          pressed: false,
        })
      : props.children;
  return React.createElement(
    HostView,
    {
      testID: props.accessibilityRole === 'button' ? 'delivery-pressable' : 'delivery-view',
      accessibilityRole: props.accessibilityRole,
      accessibilityLabel: props.accessibilityLabel,
    },
    children as never,
  );
}

vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  Pressable: (props: Record<string, unknown>) => HostPressable(props),
  StyleSheet: {
    create: <T,>(styles: T) => styles,
    hairlineWidth: 1,
  },
  Text: (props: Record<string, unknown>) => HostText(props),
  View: (props: Record<string, unknown>) => HostView(props),
}));

vi.mock('../icons/AppUiIcon', () => ({
  AppUiIcon: () => null,
}));

import { DeliveryBadge } from './DeliveryBadge';

describe('DeliveryBadge', () => {
  it('renders nothing when the storefront does not deliver', () => {
    const tree = create(<DeliveryBadge supportsDelivery={false} />);
    expect(tree.toJSON()).toBeNull();
    tree!.unmount();
  });

  it('renders a passive text pill when no onPress is provided', () => {
    let tree: ReactTestRenderer;
    act(() => {
      tree = create(<DeliveryBadge supportsDelivery />);
    });
    const json = tree!.toJSON();
    expect(json).not.toBeNull();
    expect(pressablePress.current).toBeNull();
    expect(tree!.root.findByProps({ accessibilityLabel: 'Delivers to your door' })).toBeTruthy();
    tree!.unmount();
  });

  it('renders a button and calls onPress when wired, with the shop name in the label', () => {
    const onPress = vi.fn();
    let tree: ReactTestRenderer;
    act(() => {
      tree = create(
        <DeliveryBadge supportsDelivery onPress={onPress} accessibilityLabel="Holy Smokes" />,
      );
    });

    const pressable = tree!.root.findByProps({ testID: 'delivery-pressable' });
    expect(pressable).toBeTruthy();
    const label = (pressable.props.accessibilityLabel ?? '') as string;
    expect(label).toContain('Delivers to your door');
    expect(label).toContain('Holy Smokes');

    const stopPropagation = vi.fn();
    act(() => {
      pressablePress.current?.({ stopPropagation });
    });

    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
    tree!.unmount();
  });
});
