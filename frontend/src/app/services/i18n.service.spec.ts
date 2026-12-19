import { TestBed } from '@angular/core/testing';
import { I18nService } from './i18n.service';

describe('I18nService', () => {
  let service: I18nService;

  beforeEach(() => {
    localStorage.removeItem('yearlens_ui_lang_v1');
    TestBed.configureTestingModule({});
    service = TestBed.inject(I18nService);
  });

  it('defaults to English and translates core labels', () => {
    expect(service.lang()).toBe('en');
    expect(service.t('tabEvidence')).toBe('1. Evidence');
  });

  it('toggles cleanly to pure Hindi without mixed labels and persists', () => {
    service.toggle();
    expect(service.lang()).toBe('hi');
    expect(service.t('tabEvidence')).toBe('1. सबूत');
    expect(service.t('tabEvidence')).not.toContain('Evidence');
    expect(localStorage.getItem('yearlens_ui_lang_v1')).toBe('hi');
  });
});
