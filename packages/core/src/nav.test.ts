import {describe, expect, it} from 'vitest';
import {backTarget, langFromAccept, linkTo, nextTarget, route} from './nav';

const r = (path: string, accept = 'pl-PL,pl;q=0.9') => route(new URL(path, 'https://verseon.app'), accept);

describe('Worker strony: przekierowania i 404', () => {
  it('korzeń i strony bez tagu idą na adres z tagiem języka przeglądarki', () => {
    expect(r('/')).toEqual({kind: 'redirect', status: 302, location: '/pl/'});
    expect(r('/', 'en-GB,en;q=0.8')).toMatchObject({location: '/en/'});
    expect(r('/login/', 'uk,ru;q=0.5')).toMatchObject({location: '/uk/login/'});
    expect(r('/account')).toMatchObject({status: 302, location: '/pl/account/'});
  });
  it('?lang= z linku w mailu wybiera język, reszta parametrów zostaje', () => {
    expect(r('/login/confirm/?token_hash=abc&type=signup&lang=en')).toEqual({kind: 'redirect', status: 302, location: '/en/login/confirm/?token_hash=abc&type=signup'});
  });
  it('strona z tagiem: 200, bez końcowego „/” 301', () => {
    expect(r('/en/privacy/')).toEqual({kind: 'page', page: 'privacy', lang: 'en'});
    expect(r('/uk')).toEqual({kind: 'redirect', status: 301, location: '/uk/'});
    expect(r('/pl/manual?x=1')).toEqual({kind: 'redirect', status: 301, location: '/pl/manual/?x=1'});
  });
  it('mapa dawnych adresów', () => {
    expect(r('/polityka-prywatnosci')).toMatchObject({status: 302, location: '/pl/privacy/'});
    expect(r('/en/instrukcja/')).toEqual({kind: 'redirect', status: 301, location: '/en/manual/'});
  });
  it('nieznany adres: 404 w języku tagu albo przeglądarki, pliki osobno', () => {
    expect(r('/en/nie-ma/')).toEqual({kind: 'notFound', lang: 'en'});
    expect(r('/xyz', 'uk')).toEqual({kind: 'notFound', lang: 'uk'});
    expect(r('/assets/app.js')).toEqual({kind: 'asset'});
    expect(r('/version.json')).toEqual({kind: 'asset'});
  });
  it('Accept-Language według wag', () => {
    expect(langFromAccept('de-DE,uk;q=0.7,en;q=0.9')).toBe('en');
    expect(langFromAccept('')).toBe('pl');
    expect(langFromAccept('ua')).toBe('uk');
  });
});

describe('powroty (ret) jak w poprzednim projekcie', () => {
  it('link niesie bieżący adres bez tagu, gdy cel na to pozwala', () => {
    expect(linkTo('privacy', {}, {href: '/en/manual/?ch=2', lang: 'en'})).toBe('/en/privacy/?ret=%2Fmanual%2F%3Fch%3D2');
    expect(linkTo('login', {}, {href: '/pl/account/', lang: 'pl'})).toBe('/pl/login/');
  });
  it('„Wstecz” wraca łańcuchem krok po kroku, obcy ret daje rodzica', () => {
    const href = linkTo('privacy', {}, {href: linkTo('manual', {}, {href: '/uk/account/', lang: 'uk'}), lang: 'uk'});
    expect(backTarget('privacy', {href, lang: 'uk'})).toEqual({page: 'manual', href: '/uk/manual/?ret=%2Faccount%2F'});
    expect(backTarget('manual', {href: '/uk/manual/?ret=%2Faccount%2F', lang: 'uk'})).toEqual({page: 'account', href: '/uk/account/'});
    expect(backTarget('privacy', {href: '/pl/privacy/?ret=https://zly.example/', lang: 'pl'})).toEqual({page: 'home', href: '/pl/'});
    expect(backTarget('privacy', {href: '/pl/privacy/?ret=%2FloginConfirm', lang: 'pl'})).toMatchObject({page: 'home'});
  });
  it('cel po zalogowaniu tylko na własne strony', () => {
    expect(nextTarget('/account/', 'en')).toBe('/en/account/');
    expect(nextTarget('//zly.example/', 'pl')).toBe('/pl/app/');
    expect(nextTarget('/nie-ma/', 'pl')).toBe('/pl/app/');
  });
});
