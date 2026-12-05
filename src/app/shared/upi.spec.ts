import { upiLink } from './upi';

describe('upiLink', () => {
  it('builds a standard UPI link with the amount in rupees.paise', () => {
    const l = upiLink({ upiId: 'patilfarm@okaxis', payee: 'Patil Farm', amount: 1446, note: 'Mayur' });
    expect(l.startsWith('upi://pay?')).toBe(true);
    const q = new URLSearchParams(l.split('?')[1]);
    expect(q.get('pa')).toBe('patilfarm@okaxis');
    expect(q.get('pn')).toBe('Patil Farm');
    expect(q.get('am')).toBe('1446.00');
    expect(q.get('cu')).toBe('INR');
    expect(q.get('tn')).toBe('Mayur');
  });

  it('leaves the amount out when nothing is due', () => {
    const q = new URLSearchParams(upiLink({ upiId: 'a@b', payee: '', amount: 0 }).split('?')[1]);
    expect(q.has('am')).toBe(false);
    expect(q.get('pn')).toBe('a@b');
  });
});
