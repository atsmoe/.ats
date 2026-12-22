const VERIFIED_PATTERN = /^(?:verified|已核验|完成独立核验)$/i;
const DISPUTED_PATTERN = /争议|存疑|未核验|降级|重复|错误/i;

export function getWh40kVerificationState(record, excludedIds = new Set()) {
  const explicit = [record?.verificationStatus, record?.sourceStatus, record?.verification?.status]
    .filter(value => typeof value === 'string')
    .map(value => value.trim());
  if (excludedIds.has(record?.id) || explicit.some(value => DISPUTED_PATTERN.test(value))) {
    return { code: 'disputed', label: '来源争议 / 复核中' };
  }
  if (explicit.some(value => VERIFIED_PATTERN.test(value))) {
    return { code: 'verified', label: 'VERIFIED' };
  }
  if (record?.readingSources?.some(source => source?.url?.includes('#'))) {
    return { code: 'referenced', label: '附分节出处' };
  }
  return { code: 'compiled', label: '据资料整理' };
}
