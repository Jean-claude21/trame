import { describe, expect, it } from 'vitest';
import { isFinal, isSecret, readPass, webAddress, writePass } from './guard.ts';

describe('what only the person does (spec 109)', () => {
  it('B3: paying, ordering and erasing for good are known by their words, in both languages', () => {
    for (const words of [
      'Buy now',
      'Pay now',
      'Place your order',
      'Pay €42.00',
      'Confirm payment',
      'Complete purchase',
      'Delete my account',
      'Permanently delete',
      'Payer',
      'Payer 42,00 €',
      'Acheter cet article',
      'Passer la commande',
      'Valider ma commande',
      'Confirmer le paiement',
      'Commander et payer',
      'Supprimer mon compte',
      'Effacer définitivement',
      'S’abonner',
    ])
      expect(isFinal(words), words).toBe(true);
    for (const words of [
      'Add to basket',
      'Ajouter au panier',
      'Voir mes commandes',
      'Payment methods',
      'Moyens de paiement',
      'Search',
      'Rechercher',
      'Proceed to checkout',
      'Continuer',
      'Delete filter',
      'Supprimer le filtre',
      'Suivi de commande',
      'Shop',
      'Display options',
    ])
      expect(isFinal(words), words).toBe(false);
  });
  it('B3: a password, a code and a card are the person’s', () => {
    const f = (type: string, auto = '', name = '') => isSecret({ type, auto, name });
    expect([f('password'), f('text', 'cc-number'), f('tel', 'one-time-code')]).toEqual([
      true,
      true,
      true,
    ]);
    expect([
      f('text', '', 'Numéro de carte'),
      f('text', '', 'CVV'),
      f('text', '', 'cardNumber'),
    ]).toEqual([true, true, true]);
    expect([
      f('search'),
      f('text', 'street-address', 'Adresse'),
      f('email', 'email', 'E-mail'),
    ]).toEqual([false, false, false]);
  });
  it('opens the web, never a machine nor a private network', () => {
    expect(webAddress('example.com')).toBe('https://example.com/');
    for (const bad of [
      'file:///etc/passwd',
      'chrome://settings',
      'http://127.0.0.1:8000',
      'http://169.254.169.254/latest',
      'http://[::1]/',
      'localhost',
      'http://box.local',
      'javascript:alert(1)',
      'https://a:b@example.com',
      'http://2130706433/',
    ])
      expect(webAddress(bad), bad).toBeNull();
  });
  it('B9: a pass ends, and cannot be made nor changed', () => {
    const secret = 's'.repeat(40);
    const pass = writePass({ until: 2000, touch: false }, secret);
    expect(readPass(pass, secret, 1000)).toEqual({ until: 2000, touch: false });
    expect(readPass(pass, secret, 3000)).toBeNull();
    expect(readPass(pass.replace('.0.', '.1.'), secret, 1000)).toBeNull();
    expect(readPass(pass, 'x'.repeat(40), 1000)).toBeNull();
  });
});
