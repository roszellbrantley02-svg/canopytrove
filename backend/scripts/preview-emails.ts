import {
  buildMemberWelcomeEmail,
  buildOwnerWelcomeEmail,
} from '../src/services/transactionalEmailTemplates';
import { buildDealDigestEmail } from '../src/services/dealDigestEmailTemplate';

const m = buildMemberWelcomeEmail({ displayName: 'Danielle' });
const o = buildOwnerWelcomeEmail({ displayName: 'Rozell', companyName: 'Rozell Test Dispensary' });
const d = buildDealDigestEmail({
  recipientName: 'Danielle',
  shops: [
    {
      storefrontId: '1',
      displayName: 'Green Leaf Dispensary',
      city: 'Brooklyn',
      promotionText: '20% off all live resin vapes',
      storefrontUrl: 'https://canopytrove.com/shop/1',
    },
    {
      storefrontId: '2',
      displayName: 'Harbor City Cannabis',
      city: 'Brooklyn',
      promotionText: 'Buy 2 get 1 free on pre-rolls',
      storefrontUrl: 'https://canopytrove.com/shop/2',
    },
  ],
  unsubscribeUrl: 'https://canopytrove.com/email/unsubscribe?token=abc123',
  footerAddress: 'Canopy Trove\nBrooklyn, NY',
  todayLabel: 'Saturday, December 17',
});

console.log('=== MEMBER WELCOME ===');
console.log('Subject:', m.subject);
console.log('---');
console.log(m.text);
console.log('\n\n=== OWNER WELCOME ===');
console.log('Subject:', o.subject);
console.log('---');
console.log(o.text);
console.log('\n\n=== DEAL DIGEST ===');
console.log('Subject:', d.subject);
console.log('---');
console.log(d.text);
