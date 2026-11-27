'use client';

import { useLocale } from '../../lib/i18n/locale';

export default function SafetyText({ message }: { message: string }) {
  const { t } = useLocale();
  return t(message);
}
