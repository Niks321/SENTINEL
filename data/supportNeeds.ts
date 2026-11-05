export const NO_SUPPORT_NEEDS = 'No additional assistance needs';

export const SUPPORT_NEED_OPTIONS = [
  NO_SUPPORT_NEEDS,
  'Senior Citizen',
  'Pregnant Woman',
  'Children',
  'PWD',
  'Other vulnerable person',
  'Long-term medical condition',
  'May need help evacuating',
] as const;

export function toggleSupportNeed(current: string[], option: string) {
  if (option === NO_SUPPORT_NEEDS) return current.includes(NO_SUPPORT_NEEDS) ? [] : [NO_SUPPORT_NEEDS];
  const otherNeeds = current.filter(item => item !== NO_SUPPORT_NEEDS);
  return otherNeeds.includes(option) ? otherNeeds.filter(item => item !== option) : [...otherNeeds, option];
}
