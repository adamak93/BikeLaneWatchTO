import { describe, expect, it } from 'vitest';
import { corridorAt } from './corridors.ts';

describe('corridorAt (the Bill 212 bike lanes)', () => {
  it('covers Bloor St W and Bloor St E', () => {
    expect(corridorAt('Bloor St W', 43.6475, -79.5108)?.id).toBe('bloor');
    expect(corridorAt('Bloor St E', 43.672, -79.377)?.id).toBe('bloor');
  });

  it('stops at the west end of the Bloor lanes', () => {
    expect(corridorAt('Bloor St W', 43.6383, -79.553)).toBeNull(); // Laurel Ave, far west
  });

  it("covers Avenue Rd and Queen's Park Cres (added June 2025)", () => {
    expect(corridorAt('Avenue Rd', 43.672, -79.395)?.id).toBe('avenue');
    expect(corridorAt("Queen's Park Cres E", 43.664, -79.391)?.id).toBe('avenue');
    expect(corridorAt('Avenue Rd', 43.72, -79.41)).toBeNull(); // north of Davenport: no lanes
  });

  it('covers Yonge St from Bloor to Davisville and Front to Queens Quay only', () => {
    expect(corridorAt('Yonge St', 43.6895, -79.394)?.id).toBe('yonge');
    expect(corridorAt('Yonge St', 43.644, -79.376)?.id).toBe('yonge');
    expect(corridorAt('Yonge St', 43.76, -79.41)).toBeNull();
    expect(corridorAt('Yonge St', 43.6592, -79.381)).toBeNull(); // Gerrard: no lanes
  });

  it('covers University Ave between Wellington and College', () => {
    expect(corridorAt('University Ave', 43.655, -79.388)?.id).toBe('university');
  });

  it('ignores other streets', () => {
    expect(corridorAt('Queen St W', 43.648, -79.396)).toBeNull();
  });
});
