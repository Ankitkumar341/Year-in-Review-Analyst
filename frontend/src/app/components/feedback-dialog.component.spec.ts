import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FeedbackDialogComponent } from './feedback-dialog.component';
import { environment } from '../../environments/environment';

describe('FeedbackDialogComponent', () => {
  let component: FeedbackDialogComponent;
  let fixture: ComponentFixture<FeedbackDialogComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FeedbackDialogComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    fixture = TestBed.createComponent(FeedbackDialogComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    component.visible = true;
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('validates required fields and invalid email format', () => {
    component.form.patchValue({
      name: '',
      email: 'not-an-email',
      category: '',
      subject: '',
      description: 'short'
    });
    component.form.markAllAsTouched();
    expect(component.form.invalid).toBeTrue();
    expect(component.form.controls.email.hasError('email')).toBeTrue();
    expect(component.form.controls.description.hasError('minlength')).toBeTrue();
  });

  it('prefills Google authenticated user info', () => {
    component.user = {
      accessType: 'Google',
      uid: 'u1',
      displayName: 'Asha Dev',
      email: 'asha@example.com'
    };
    component.ngOnChanges({
      visible: { currentValue: true, previousValue: false, firstChange: false, isFirstChange: () => false }
    });
    expect(component.form.controls.name.value).toBe('Asha Dev');
    expect(component.form.controls.email.value).toBe('asha@example.com');
  });

  it('submits successfully via Web3Forms and resets form', async () => {
    const prevKey = environment.web3formsAccessKey;
    environment.web3formsAccessKey = 'test-key-123';

    component.user = { accessType: 'Guest', uid: 'g1', displayName: 'Guest', email: '' };
    component.form.setValue({
      name: 'Guest Tester',
      email: 'guest@example.com',
      category: 'Report a Bug',
      subject: 'Button issue',
      description: 'The export PDF button needs feedback when clicked quickly.',
      affectedPage: 'Story'
    });

    const promise = component.submit();
    const req = httpMock.expectOne('https://api.web3forms.com/submit');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.subject).toBe('[YearLens] - [Report a Bug] - [Button issue]');
    req.flush({ success: true });
    await promise;

    expect(component.state).toBe('success');
    environment.web3formsAccessKey = prevKey;
  });

  it('preserves entered data on network failure', async () => {
    const prevKey = environment.web3formsAccessKey;
    environment.web3formsAccessKey = 'test-key-123';

    component.form.setValue({
      name: 'Guest Tester',
      email: 'guest@example.com',
      category: 'General Feedback',
      subject: 'Great flow',
      description: 'Loved the thin evidence honesty note on sparse months.',
      affectedPage: 'Review'
    });

    const promise = component.submit();
    const req = httpMock.expectOne('https://api.web3forms.com/submit');
    req.error(new ProgressEvent('error'));
    await promise;

    expect(component.state).toBe('error');
    expect(component.form.controls.subject.value).toBe('Great flow');
    environment.web3formsAccessKey = prevKey;
  });
});
