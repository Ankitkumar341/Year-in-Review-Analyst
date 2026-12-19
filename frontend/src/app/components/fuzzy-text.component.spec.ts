import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FuzzyTextComponent } from './fuzzy-text.component';

describe('FuzzyTextComponent', () => {
  let fixture: ComponentFixture<FuzzyTextComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FuzzyTextComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(FuzzyTextComponent);
    fixture.componentInstance.text = 'no fluff, just evidence.';
    fixture.detectChanges();
  });

  it('renders glitch layers with aria-hidden so screen readers read text once', () => {
    const el: HTMLElement = fixture.nativeElement;
    const main = el.querySelector('.fuzzy-main');
    const hiddenLayers = el.querySelectorAll('.fuzzy-layer[aria-hidden="true"]');

    expect(main?.textContent?.trim()).toBe('no fluff, just evidence.');
    expect(hiddenLayers.length).toBe(2);
  });
});
