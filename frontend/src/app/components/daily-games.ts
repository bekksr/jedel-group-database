import { Component, inject, OnDestroy, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { Auth } from '../auth';
import { UiLanguage } from '../core/ui-language';

type GameKey = 'quiz' | 'memory';
interface Question {question: string; choices: string[];}
interface Attempt {id: number; attempt_number: number; started_at: string; challenge: {questions?: Question[]; deck?: number[]};}
interface Game {title: string; description: string; attempts_used: number; attempts_remaining: number; active: Attempt | null;}
interface State {date: string; balance: number; streak: number; daily_limit: number; games: Record<GameKey, Game>;}

@Component({
  selector: 'app-daily-games',
  styles: [`
    :host{display:block;border-top:1px solid var(--line);margin-top:4px;padding-top:4px}
    .toggle{width:100%;text-align:start;padding:9px 12px;border:0;border-radius:6px;background:transparent;color:var(--text);font:inherit;cursor:pointer}
    .toggle:hover,.choice:hover,.card:hover{background:var(--tint);color:var(--accent)}
    .games{width:min(340px,calc(100vw - 48px));max-height:min(72vh,620px);overflow:auto;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--surface);box-shadow:0 10px 24px #172a451a;white-space:normal}
    .stats{display:flex;justify-content:space-between;gap:8px;color:var(--muted);font-size:12px;margin:0 0 8px}
    article{padding:10px 0;border-top:1px solid var(--line)}h3{font-size:14px;margin:0 0 5px}p{font-size:12px;margin:4px 0 8px;line-height:1.45}
    .choice{display:block;width:100%;text-align:start;margin:4px 0;padding:7px 9px;border:1px solid var(--line);border-radius:7px;background:var(--surface);color:var(--text);font:inherit;font-size:12px;cursor:pointer}
    .choice[aria-pressed="true"]{border-color:var(--accent);background:var(--tint)}
    .start,.submit{width:100%;margin-top:5px}
    .board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:8px}
    .card{aspect-ratio:1;display:grid;place-items:center;min-width:0;padding:0;border:1px solid var(--line);border-radius:8px;background:var(--surface-subtle);color:var(--text);font-size:18px;font-weight:750;cursor:pointer}
    .card[aria-pressed="true"]{border-color:var(--accent);background:var(--tint)}.card.matched{text-decoration:line-through;opacity:.6;cursor:default}
    .choice:disabled,.card:disabled{cursor:default;opacity:.7}.status{color:var(--accent);font-size:12px}.error{color:var(--danger,#a22);font-size:12px}
  `],
  template: `
    <button class="toggle" type="button" [attr.aria-expanded]="open()" (click)="toggle()">🎮 {{text('Daily bonus games')}} @if(!open() && state(); as compact) { · {{compact.balance}} {{text('pts')}} }</button>
    @if(open()) {
      <section class="games" aria-label="Daily bonus mini-games">
        @if(busy() && !state()) {<p role="status">{{text('Loading today’s games…')}}</p>}
        @if(state(); as current) {
          <p class="stats"><span>{{current.balance}} {{text('points')}}</span><span>{{current.streak}} {{text('day streak')}}</span><span>{{text('Up to {points} today',{points:current.daily_limit})}}</span></p>
          @for(entry of gameEntries(); track entry.key) {
            <article>
              <h3>{{entry.game.title}}</h3>
              <p>{{entry.game.description}}</p>
              <p class="status">{{text('{count} attempts left today',{count:entry.game.attempts_remaining})}}</p>
              @if(entry.key === 'quiz' && entry.game.active; as attempt) {
                @for(question of attempt.challenge.questions; track $index; let questionNumber = $index) {
                  <p><strong>{{question.question}}</strong></p>
                  @for(choice of question.choices; track $index) {
                    <button class="choice" type="button" [disabled]="busy()" [attr.aria-pressed]="quizAnswers()[questionNumber] === $index" (click)="selectAnswer(questionNumber,$index)">{{choice}}</button>
                  }
                }
                <button class="submit" type="button" [disabled]="busy() || quizAnswers().some(answer => answer === null)" (click)="completeQuiz(attempt)">{{text('Submit both answers')}}</button>
              } @else if(entry.key === 'memory' && entry.game.active; as attempt) {
                <p class="status">{{text('Time') }}: {{(remainingMs()/1000).toFixed(1)}} s</p>
                <div class="board" role="group" aria-label="4 by 4 memory match board">
                  @for(card of attempt.challenge.deck; track $index) {
                    <button class="card" type="button" [disabled]="busy() || remainingMs() === 0 || matched().includes($index) || flipping()" [class.matched]="matched().includes($index)" [attr.aria-pressed]="revealed().includes($index) || matched().includes($index)" (click)="pickCard($index,attempt)">{{cardFace($index,card)}}</button>
                  }
                </div>
                @if(error() && (matched().length === 16 || remainingMs() === 0)) {<button class="secondary submit" type="button" [disabled]="busy()" (click)="retryMemory(attempt)">{{text('Retry saving result')}}</button>}
              } @else if(entry.game.active) {
                <button class="secondary start" type="button" (click)="start(entry.key)">{{text('Resume attempt')}}</button>
              } @else if(entry.game.attempts_remaining > 0) {
                <button class="secondary start" type="button" [disabled]="busy()" (click)="start(entry.key)">{{text(entry.key === 'quiz' ? 'Play quiz' : 'Play memory match')}}</button>
              } @else {<p class="status">{{text('No attempts left today. Come back tomorrow.')}}</p>}
            </article>
          }
          <p class="status" aria-live="polite">{{message()}}</p>
        }
        @if(error()) {<p class="error" role="alert">{{error()}}</p>}
      </section>
    }
  `
})
export class DailyGames implements OnDestroy {
  private readonly auth = inject(Auth);
  private readonly http = inject(HttpClient);
  private readonly language = inject(UiLanguage);
  readonly text = this.language.text;
  readonly open = signal(false); readonly busy = signal(false); readonly state = signal<State | null>(null);
  readonly error = signal(''); readonly message = signal('');
  readonly quizAnswers = signal<(number | null)[]>([null, null]);
  readonly revealed = signal<number[]>([]); readonly matched = signal<number[]>([]); readonly flipping = signal(false);
  readonly remainingMs = signal(30000);
  private memoryStartedAt = 0; private clock?: ReturnType<typeof setInterval>;
  private timeoutCompletion?: ReturnType<typeof setTimeout>;

  gameEntries() { const value = this.state(); return value ? (['quiz', 'memory'] as const).map(key => ({key, game: value.games[key]})) : []; }
  private endpoint() { return this.auth.base.replace(/auth\/$/, 'rewards/daily-games/'); }
  private languageQuery() { return '?lang=' + encodeURIComponent(this.language.current()); }
  activeAttempt(key: GameKey) { return this.state()?.games[key].active ?? null; }
  async toggle() { this.open.update(value => !value); if (this.open() && !this.state()) await this.load(); }
  async load() {
    this.busy.set(true); this.error.set('');
    try {
      const value = await firstValueFrom(this.http.get<State>(this.endpoint(), {params: {lang: this.language.current()}}));
      this.state.set(value);
      if (value.games.memory.active && !this.memoryStartedAt) this.beginClock(value.games.memory.active);
    } catch { this.error.set(this.text('Could not load daily games. Refresh and try again.')); }
    finally { this.busy.set(false); }
  }
  async start(game_key: GameKey) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.message.set('');
    try {
      await this.auth.csrf();
      const response = await firstValueFrom(this.http.post<{attempt: Attempt; state: State}>(this.endpoint() + this.languageQuery(), {action: 'start', game_key}));
      this.state.set(response.state);
      this.quizAnswers.set([null, null]); this.revealed.set([]); this.matched.set([]); this.flipping.set(false);
      if (game_key === 'memory') this.beginClock(response.attempt);
    } catch { this.error.set(this.text('Could not start this game. Refresh and try again.')); }
    finally { this.busy.set(false); }
  }
  selectAnswer(question: number, answer: number) {
    this.quizAnswers.update(current => current.map((value, index) => index === question ? answer : value));
  }
  async completeQuiz(attempt: Attempt) {
    if (this.busy() || this.quizAnswers().some(answer => answer === null)) return;
    this.busy.set(true); this.error.set('');
    try {
      await this.auth.csrf();
      const response = await firstValueFrom(this.http.post<{points_earned: number; correct_answers: boolean[]; state: State}>(this.endpoint() + this.languageQuery(), {
        action: 'complete', game_key: 'quiz', attempt_id: attempt.id, answers: this.quizAnswers()
      }));
      this.state.set(response.state);
      const correct = response.correct_answers.filter(Boolean).length;
      this.message.set(this.text('{correct} of 2 correct · +{points} points', {correct, points: response.points_earned}));
      this.quizAnswers.set([null, null]);
    } catch { this.error.set(this.text('Could not save this game. Refresh and try again.')); }
    finally { this.busy.set(false); }
  }
  cardFace(index: number, value: number) {
    return this.matched().includes(index) || this.revealed().includes(index) ? String(value) : '?';
  }
  private beginClock(attempt: Attempt) {
    this.stopClock();
    const elapsed = Math.max(0, Date.now() - Date.parse(attempt.started_at));
    this.memoryStartedAt = performance.now() - elapsed; this.remainingMs.set(Math.max(0, 30000 - elapsed));
    this.clock = setInterval(() => {
      const remaining = Math.max(0, 30000 - (performance.now() - this.memoryStartedAt));
      this.remainingMs.set(remaining);
      if (remaining === 0) {
        this.stopClock();
        const attempt = this.activeAttempt('memory');
        if (attempt) this.timeoutCompletion = setTimeout(() => {
          if (!this.busy() && this.activeAttempt('memory')?.id === attempt.id)
            this.completeMemory(attempt, this.movesByAttempt.get(attempt.id) ?? []);
        }, 500);
      }
    }, 100);
  }
  private stopClock() {
    if (this.clock) clearInterval(this.clock);
    if (this.timeoutCompletion) clearTimeout(this.timeoutCompletion);
    this.clock = undefined; this.timeoutCompletion = undefined;
  }
  ngOnDestroy() { this.stopClock(); }
  async pickCard(index: number, attempt: Attempt) {
    const deck = attempt.challenge.deck;
    if (!deck || this.flipping() || this.busy() || this.matched().includes(index) || this.revealed().includes(index)) return;
    const pair = [...this.revealed(), index]; this.revealed.set(pair);
    const moves = [...(this.movesByAttempt.get(attempt.id) ?? []), index]; this.movesByAttempt.set(attempt.id, moves);
    if (pair.length < 2) return;
    this.flipping.set(true);
    await new Promise(resolve => setTimeout(resolve, 450));
    if (deck[pair[0]!] === deck[pair[1]!]) {
      const matched = [...this.matched(), ...pair]; this.matched.set(matched);
      this.revealed.set([]); this.flipping.set(false);
      if (matched.length === 16) await this.completeMemory(attempt, moves);
    } else {
      this.revealed.set([]); this.flipping.set(false);
    }
  }
  private movesByAttempt = new Map<number, number[]>();
  retryMemory(attempt: Attempt) { return this.completeMemory(attempt, this.movesByAttempt.get(attempt.id) ?? []); }
  private async completeMemory(attempt: Attempt, moves: number[]) {
    this.busy.set(true); this.error.set(''); this.stopClock();
    const elapsedMs = Math.max(0, Math.round(performance.now() - this.memoryStartedAt));
    try {
      await this.auth.csrf();
      const response = await firstValueFrom(this.http.post<{points_earned: number; under_time_limit: boolean; timed_out: boolean; state: State}>(this.endpoint() + this.languageQuery(), {
        action: 'complete', game_key: 'memory', attempt_id: attempt.id, moves, elapsed_ms: elapsedMs
      }));
      this.state.set(response.state); this.movesByAttempt.delete(attempt.id); this.memoryStartedAt = 0;
      this.message.set(response.under_time_limit ? this.text('Board cleared in time · +{points} points!', {points: response.points_earned}) : response.timed_out ? this.text('Time is up. The attempt has ended.') : this.text('Board cleared, but the 30-second bonus was missed.'));
    } catch {
      try {
        const latest = await firstValueFrom(this.http.get<State>(this.endpoint(), {params: {lang: this.language.current()}}));
        this.state.set(latest);
        if (latest.games.memory.active?.id !== attempt.id) {
          this.movesByAttempt.delete(attempt.id); this.memoryStartedAt = 0; this.error.set('');
          this.message.set(this.text('Game state refreshed. Check your bonus balance.'));
          return;
        }
      } catch { /* Keep the retry action available when the API is still unreachable. */ }
      this.error.set(this.text('Could not save this game. Refresh and try again.'));
    }
    finally { this.busy.set(false); }
  }
}
