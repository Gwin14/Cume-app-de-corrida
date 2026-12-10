import { ActionSheetIOS, Alert } from 'react-native';

export interface SheetAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

/** Native action sheet on iOS, simple dialog on Android. */
export function showActions(title: string | undefined, actions: SheetAction[]) {
  if (process.env.EXPO_OS === 'ios') {
    const options = [...actions.map((a) => a.label), 'Cancelar'];
    const destructiveButtonIndex = actions.map((a, i) => (a.destructive ? i : -1)).filter((i) => i >= 0);
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options, cancelButtonIndex: options.length - 1, destructiveButtonIndex },
      (i) => {
        if (i < actions.length) actions[i].onPress();
      },
    );
    return;
  }
  Alert.alert(title ?? '', undefined, [
    ...actions.map((a) => ({ text: a.label, onPress: a.onPress, style: a.destructive ? ('destructive' as const) : ('default' as const) })),
    { text: 'Cancelar', style: 'cancel' as const },
  ]);
}
