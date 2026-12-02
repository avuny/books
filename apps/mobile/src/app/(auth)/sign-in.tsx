import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * Scaffold only. Mirrors apps/web/src/routes/auth/sign-in.tsx.
 * Real form lives in src/features/auth-module/forms/.
 * Do not hard-code copy — it comes from @avuny/contracts locales via useTranslation.
 */
export default function SignInScreen() {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('auth:signIn.title')}</Text>
    </View>
  );
}
