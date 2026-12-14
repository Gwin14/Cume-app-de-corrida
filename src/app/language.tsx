import { ScrollView, View } from 'react-native';

import { Divider, Group, Icon, ListRow } from '@/components/ui';
import { deviceLang, LANG_NAMES, LANGS, t, type LangPref } from '@/i18n';
import { useProfile } from '@/store/profile';
import { space, useColors } from '@/theme';

/** Language picker. Choosing one remounts the app in that language (root layout). */
export default function LanguageScreen() {
  const c = useColors();
  const language = useProfile((s) => s.language);
  const options: LangPref[] = ['system', ...LANGS];
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, paddingBottom: 80 }}>
      <Group footer={t('language.footer')}>
        {options.map((o, i) => (
          <View key={o}>
            <ListRow
              title={o === 'system' ? t('settings.languageSystem', { name: LANG_NAMES[deviceLang()] }) : LANG_NAMES[o]}
              chevron={false}
              onPress={() => useProfile.getState().set({ language: o })}
              right={language === o ? <Icon name="check" size={16} color={c.accent} weight="bold" /> : null}
            />
            {i < options.length - 1 ? <Divider inset={space.l} /> : null}
          </View>
        ))}
      </Group>
    </ScrollView>
  );
}
