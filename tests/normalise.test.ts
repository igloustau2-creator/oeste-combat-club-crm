// Unit tests for the normalisation helpers: ugly inputs first. Every helper must return null rather than guess.
import { describe, expect, test } from 'vitest';
import { normEmail, normPhone, normName, normDate, normCity, normAmount, normYesNo, firstCompatible, isMobile, parseCSV } from '@/lib/core/normalise';

describe('email', () => {
  test('trims and lowercases', () => expect(normEmail('  Maria.Lopez@Hotmail.COM ')).toBe('maria.lopez@hotmail.com'));
  test('gmail dots and +tag collapse (D3)', () => {
    expect(normEmail('Javier.Gomez+bjj@gmail.com')).toBe('javiergomez@gmail.com');
    expect(normEmail('j.a.v.i@googlemail.com')).toBe('javi@gmail.com');
  });
  test('non-gmail keeps dots and +tag', () => expect(normEmail('ana.ruiz+gym@outlook.es')).toBe('ana.ruiz+gym@outlook.es'));
  test('placeholders are null', () => ['no tiene', 'n/a', 'pendiente', 'sin email', '', '   '].forEach(v => expect(normEmail(v)).toBeNull()));
  test('broken shapes are null', () => ['javi@', '@gmail.com', 'a@b', 'ana ruiz@gmail.com', 'ana@@gmail.com', '+tag@gmail.com'].forEach(v => expect(normEmail(v)).toBeNull()));
  test('typo domain is NOT corrected', () => expect(normEmail('ana@gmail.con')).toBe('ana@gmail.con'));
  test('non-string is null', () => { expect(normEmail(null)).toBeNull(); expect(normEmail(undefined)).toBeNull(); expect(normEmail(612345678)).toBeNull(); });
});

describe('phone', () => {
  test('Spanish variants to E.164', () => ['612345678', '612 345 678', '+34 612 34 56 78', '0034612345678', '34612345678', '612-345-678', '(+34) 612345678', '+34612345678'].forEach(v => expect(normPhone(v)).toBe('+34612345678')));
  test('landline kept', () => expect(normPhone('91 234 56 78')).toBe('+34912345678'));
  test('8 digits is null, not padded', () => expect(normPhone('61234567')).toBeNull());
  test('10 digits without prefix is null', () => expect(normPhone('6123456789')).toBeNull());
  test('starting with 5 is null (not a Spanish range)', () => expect(normPhone('512345678')).toBeNull());
  test('foreign only with explicit prefix', () => {
    expect(normPhone('+44 7700 900123')).toBe('+447700900123');
    expect(normPhone('0044 7700 900123')).toBe('+447700900123');
    expect(normPhone('447700900123')).toBeNull();
  });
  test('letters are null', () => { expect(normPhone('6123 four 5678')).toBeNull(); expect(normPhone('no tiene')).toBeNull(); });
  test('blank is null', () => { expect(normPhone('')).toBeNull(); expect(normPhone(null)).toBeNull(); });
  test('WhatsApp reach: mobiles and foreign numbers, not landlines', () => {
    expect(isMobile('+34612345678')).toBe(true); expect(isMobile('+34712345678')).toBe(true);
    expect(isMobile('+34912345678')).toBe(false); expect(isMobile('+447700900123')).toBe(true); expect(isMobile(null)).toBe(false);
  });
});

describe('name', () => {
  test('"SURNAMES, FIRST" reordered and folded', () => expect(normName('GÓMEZ RUIZ, JAVIER')?.full).toBe('javier gomez ruiz'));
  test('double spaces collapsed', () => expect(normName('  Íñigo   Peñalver ')?.full).toBe('inigo penalver'));
  test('digits (phone typed in name field) is null', () => { expect(normName('612 345 678')).toBeNull(); expect(normName('Javi 2')).toBeNull(); });
  test('email in name is null', () => expect(normName('ana@gmail.com')).toBeNull());
  test('two commas is null', () => expect(normName('a, b, c')).toBeNull());
  test('initial with a dot', () => expect(normName('Javi G.')?.tokens).toEqual(['javi', 'g']));
  test('first-name compatibility', () => {
    expect(firstCompatible('javi', 'javier')).toBe(true);
    expect(firstCompatible('alex', 'alejandro')).toBe(true);
    expect(firstCompatible('lucas', 'elena')).toBe(false);
    expect(firstCompatible('al', 'alba')).toBe(false);
  });
});

describe('date', () => {
  test('dd/mm/yyyy', () => expect(normDate('03/04/2026')).toBe('2026-04-03'));
  test('ISO with time', () => { expect(normDate('2026-04-03T19:05:00')).toBe('2026-04-03T19:05'); expect(normDate('2026-04-03 19:05')).toBe('2026-04-03T19:05'); });
  test('impossible values are null', () => ['31/02/2025', '00/05/2024', '15/13/2025', '2025-31-01', '29/02/2025', '2026-04-03 25:00'].forEach(v => expect(normDate(v)).toBeNull()));
  test('leap day valid', () => expect(normDate('29/02/2024')).toBe('2024-02-29'));
  test('other formats are null, not guessed', () => ['3/4/2026', '2026/04/03', '03-04-2026', 'ayer', ''].forEach(v => expect(normDate(v)).toBeNull()));
});

describe('city, amount, yes/no', () => {
  test('city variants', () => {
    expect(normCity('POZUELO DE ALARCÓN')).toBe('pozuelo de alarcon');
    expect(normCity('Pozuelo de Alarcón (Madrid)')).toBe('pozuelo de alarcon');
    expect(normCity('28223')).toBe('pozuelo de alarcon');
    expect(normCity('Pozuelo')).toBe('pozuelo de alarcon');
  });
  test('unknown postcode is null', () => expect(normCity('28999')).toBeNull());
  test('amount with comma decimal', () => { expect(normAmount('69,00')).toBe(69); expect(normAmount('1.5.0')).toBeNull(); expect(normAmount('gratis')).toBeNull(); });
  test('yes/no', () => {
    expect(normYesNo('si')).toBe(true); expect(normYesNo('Sí')).toBe(true); expect(normYesNo('N')).toBe(false);
    expect(normYesNo('')).toBeNull(); expect(normYesNo('quizá')).toBeNull();
  });
});

describe('csv', () => {
  test('quoted commas, doubled quotes and CRLF', () => {
    expect(parseCSV('a,b\r\n"x, y","he said ""hi"""\r\n')).toEqual([{ a: 'x, y', b: 'he said "hi"' }]);
  });
});
