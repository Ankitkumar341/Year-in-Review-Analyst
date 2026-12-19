import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { VoiceBriefComponent, BRIEF_LANGUAGES } from './voice-brief.component';

describe('VoiceBriefComponent', () => {
  let component: VoiceBriefComponent;
  let fixture: ComponentFixture<VoiceBriefComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VoiceBriefComponent],
      providers: [provideHttpClient()]
    }).compileComponents();

    fixture = TestBed.createComponent(VoiceBriefComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('exposes exactly 12 supported languages', () => {
    expect(BRIEF_LANGUAGES.length).toBe(12);
    expect(component.languages.some(l => l.code === 'hi')).toBeTrue();
    expect(component.languages.some(l => l.code === 'en')).toBeTrue();
  });

  it('returns cleanly to idle state when stop() is called', () => {
    component.loading.set(true);
    component.speaking.set(true);
    component.paused.set(true);
    component.progressPct.set(42);
    component.statusNote.set('Playing...');

    component.stop();

    expect(component.loading()).toBeFalse();
    expect(component.speaking()).toBeFalse();
    expect(component.paused()).toBeFalse();
    expect(component.progressPct()).toBe(0);
    expect(component.statusNote()).toBe('');
  });

  it('defaults playback speed to natural 1.15x', () => {
    expect(component.rate).toBe(1.15);
  });
});
