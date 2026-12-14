import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

/** Scaffold only. Mirrors apps/web/src/routes/auth/sign-up.tsx. */
export default function SignUpScreen() {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('auth:signUp.title')}</Text>
    </View>
  );
}
