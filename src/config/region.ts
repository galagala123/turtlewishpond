/**
 * 地区相关的文案与开关。地区只用浏览器语言粗略判断，用于展示合规文案，不做定位。
 * 可用 URL 参数 ?region=EU 等覆盖。年龄门槛等数值上线前需当地律师确认。
 */
export type RegionCode = 'DEFAULT' | 'US' | 'EU' | 'BR' | 'JP' | 'KR' | 'SG' | 'MY' | 'TH' | 'CN'

export interface RegionConfig {
  /** 最低使用年龄 */
  minAge: number
  /** 是否显示统计同意选项（当前版本未接入任何统计，选项只记录偏好） */
  askAnalyticsConsent: boolean
  consentTitle: string
  consentBody: string
  privacyExtra: string
}

const BASE_BODY =
  "Turtle Wish Pond is a free wishing game. There's no sign-up, and we don't collect your email or phone number. " +
  'Your wish stays on your device and is never uploaded.'

export const REGIONS: Record<RegionCode, RegionConfig> = {
  DEFAULT: {
    minAge: 13,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY,
    privacyExtra: '',
  },
  US: {
    minAge: 13,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY,
    privacyExtra: 'We do not target children under 13, do not collect their personal information, and do not show targeted ads.',
  },
  EU: {
    // GDPR 第 8 条各成员国在 13–16 岁之间，取最高值
    minAge: 16,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY + ' Until you agree, this page makes no requests to any third party.',
    privacyExtra: 'You can withdraw stats consent at any time in the Privacy Policy.',
  },
  BR: {
    // LGPD 对 12 岁以下儿童要求家长同意，这里取 13；上线前需律师核实
    minAge: 13,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY,
    privacyExtra: '',
  },
  JP: {
    minAge: 13,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY,
    privacyExtra: '',
  },
  KR: {
    minAge: 14,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY,
    privacyExtra: '',
  },
  SG: {
    minAge: 13,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY + ' Coins in the game are free and cannot be bought, redeemed or transferred.',
    privacyExtra: '',
  },
  MY: {
    minAge: 13,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY,
    privacyExtra: '',
  },
  TH: {
    minAge: 13,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY,
    privacyExtra: '',
  },
  CN: {
    minAge: 14,
    askAnalyticsConsent: true,
    consentTitle: 'Welcome to Turtle Wish Pond',
    consentBody: BASE_BODY,
    privacyExtra: '',
  },
}

const EU_COUNTRIES = new Set(
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO'.split(' '),
)

export function detectRegion(): RegionCode {
  const forced = new URLSearchParams(location.search).get('region')?.toUpperCase()
  if (forced && forced in REGIONS) return forced as RegionCode

  const lang = navigator.language || ''
  const [primary, country = ''] = lang.split('-')
  const c = country.toUpperCase()
  if (EU_COUNTRIES.has(c)) return 'EU'
  if (c === 'US') return 'US'
  if (c === 'BR' || lang === 'pt-BR') return 'BR'
  if (primary === 'ja' || c === 'JP') return 'JP'
  if (primary === 'ko' || c === 'KR') return 'KR'
  if (c === 'SG') return 'SG'
  if (primary === 'ms' || c === 'MY') return 'MY'
  if (primary === 'th' || c === 'TH') return 'TH'
  if (c === 'CN' || lang === 'zh-Hans') return 'CN'
  return 'DEFAULT'
}

/** 同意内容有变化时递增，会让用户重新确认 */
export const CONSENT_VERSION = 1
