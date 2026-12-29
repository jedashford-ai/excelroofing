import test from 'node:test';
import assert from 'node:assert/strict';
import { profileCampaign } from '../src/scripts/profile-campaign.js';

const search = '?utm_source=google&utm_medium=organic&utm_campaign=google_business_profile';

test('the profile homepage link supplies only the three fixed campaign fields', () => {
  const expected = {
    campaign_source: 'google', campaign_medium: 'organic', campaign_name: 'google_business_profile'
  };
  assert.deepEqual(profileCampaign({ pathname: '/', search }), expected);
  assert.deepEqual(profileCampaign({ pathname: '/', search: search + '&anything=ignore&email=ignore' }), expected);
});

test('other pages, campaigns and ambiguous tags keep the normal traffic attribution', () => {
  assert.deepEqual(profileCampaign({ pathname: '/flat-roof-repairs/', search }), {});
  for (const query of ['', '?utm_campaign=google_business_profile', search.replace('organic','cpc'),
    search.replace('google_business_profile','elsewhere'), search + '&utm_source=another']) {
    assert.deepEqual(profileCampaign({ pathname: '/', search: query }), {});
  }
});
