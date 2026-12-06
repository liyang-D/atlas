"""Real-input inactivity tracking, independent of background requests."""
import math
import threading
import time


class ActivityClock:
    def __init__(self, timeout=600, clock=time.monotonic):
        self.timeout = timeout
        self._clock = clock
        self._last = clock()
        self._lock = threading.Lock()

    def note(self, age=0):
        if isinstance(age, bool) or not isinstance(age, (int, float)) or not math.isfinite(age) or age < 0:
            raise ValueError('Activity age must be a non-negative finite number.')
        now = self._clock()
        with self._lock:
            self._last = max(self._last, now - age)

    def expired(self):
        with self._lock:
            return self.timeout > 0 and self._clock() - self._last >= self.timeout
