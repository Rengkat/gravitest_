import { Injectable, Optional } from '@nestjs/common';
import { CacheService } from 'src/redis/cache.service';
import { Subject, Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { NotificationEvent } from '../types/notification.types';

@Injectable()
export class NotificationEventsEmitter {
  private readonly streams = new Map<string, Subject<NotificationEvent>>();

  // Optional so unit specs that build the emitter alone keep working. With Redis, an event
  // raised on one instance also reaches the user's tabs connected to the others.
  constructor(@Optional() private readonly cache?: CacheService) {
    this.cache?.subscribe<NotificationEvent>('notifications:events', (event, fromSelf) => {
      if (!fromSelf) this.deliver(event);
    });
  }

  emit(event: NotificationEvent): void {
    this.deliver(event);
    void this.cache?.publish('notifications:events', event);
  }

  // Delivers instantly only to this specific user's connected tabs
  private deliver(event: NotificationEvent): void {
    this.streams.get(event.userId)?.next(event);
  }

  streamFor(userId: string): Observable<NotificationEvent> {
    if (!this.streams.has(userId)) {
      this.streams.set(userId, new Subject<NotificationEvent>());
    }

    const subject = this.streams.get(userId)!;

    // Return the stream wrapped in a self-cleaning lifecycle handler
    return subject.asObservable().pipe(
      finalize(() => {
        // finalize() runs automatically whenever ANY tab unsubscribes/disconnects
        // ONLY delete the stream if NO other tabs/devices are listening
        if (subject && !subject.observed) {
          this.streams.delete(userId);
        }
      }),
    );
  }
}
