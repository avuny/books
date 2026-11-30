import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

/** Scaffold only. Mirrors apps/web/src/routes/auth/forgot-password.tsx. */
export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  return (
    <View>
      <Text>{t('auth:forgotPassword.title')}</Text>
    </View>
  );
}
