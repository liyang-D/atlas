"""Portable locking and durability for Atlas's local JSON stores.

A lock lives on a stable sidecar, never the JSON inode replaced during save.
File descriptors release locks on close and on process exit.
"""
from __future__ import annotations
import errno
import os
import time


def lock_file(handle, timeout=30):
    if os.name != 'nt':
        import fcntl
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
        return
    import msvcrt
    if os.fstat(handle.fileno()).st_size == 0:
        handle.write(b'\0'); handle.flush()
    deadline = time.monotonic() + timeout
    while True:
        handle.seek(0)
        try:
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            return
        except OSError:
            if time.monotonic() >= deadline:
                raise TimeoutError('The data store is busy. Please try again.')
            time.sleep(.05)


def fsync_directory(path):
    # Windows has no portable directory fsync. Files are still flushed before
    # a same-directory atomic replacement; write conflicts remain locked.
    if os.name == 'nt':
        return
    descriptor = os.open(path, os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0))
    try:
        try:
            os.fsync(descriptor)
        except OSError as exc:
            if exc.errno not in {errno.EINVAL, getattr(errno, 'ENOTSUP', errno.EINVAL)}:
                raise
    finally:
        os.close(descriptor)
