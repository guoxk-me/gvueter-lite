import { useAppI18n } from '@/locales';

// AI modified: the order examples share labels and fallback behavior.
export function useOrderLabels() {
  const { t } = useAppI18n();
  function translateOrderStatus(status: string) {
    return status === '已完成'
      ? t('pages.tables.orders.status.completed')
      : t('pages.tables.orders.status.pending');
  }
  function translateOrderRegion(region: string) {
    const map: Record<string, string> = {
      上海: t('pages.tables.orders.region.shanghai'),
      杭州: t('pages.tables.orders.region.hangzhou'),
      深圳: t('pages.tables.orders.region.shenzhen'),
      北京: t('pages.tables.orders.region.beijing'),
    };
    return map[region] ?? region;
  }
  function translateOrderChannel(channel: string) {
    const map: Record<string, string> = {
      企业直签: t('pages.tables.orders.channel.direct'),
      线上商城: t('pages.tables.orders.channel.online'),
      渠道合作: t('pages.tables.orders.channel.partner'),
    };
    return map[channel] ?? channel;
  }
  function translatePaymentStatus(paymentStatus: string) {
    const map: Record<string, string> = {
      未收款: t('pages.tables.orders.paymentStatus.unpaid'),
      部分收款: t('pages.tables.orders.paymentStatus.partial'),
      已结清: t('pages.tables.orders.paymentStatus.paid'),
    };
    return map[paymentStatus] ?? paymentStatus;
  }

  return {
    translateOrderStatus,
    translateOrderRegion,
    translateOrderChannel,
    translatePaymentStatus,
  };
}
