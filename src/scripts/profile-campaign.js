// Only recognise our Business Profile homepage link. Never pass query values to GA.
export function profileCampaign({ pathname, search }) {
  if (pathname !== '/' || !search) return {};
  const params = new URLSearchParams(search);
  const matches = (key, value) => params.getAll(key).length === 1 && params.get(key) === value;
  if (!matches('utm_source', 'google') || !matches('utm_medium', 'organic')
    || !matches('utm_campaign', 'google_business_profile')) return {};
  return {
    campaign_source: 'google',
    campaign_medium: 'organic',
    campaign_name: 'google_business_profile'
  };
}
