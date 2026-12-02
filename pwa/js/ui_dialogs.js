// vibesODB2 Native <dialog> Management & In-App Confirmation Helpers
// Uses native HTMLDialogElement.showModal() with graceful light-dismiss fallback
// where `closedby="any"` is not yet supported.

export function openNativeDialog(dialogEl) {
  if (!dialogEl) return;
  if (typeof dialogEl.showModal === 'function') {
    if (!dialogEl.open) {
      dialogEl.showModal();
    }
  } else {
    dialogEl.setAttribute('open', '');
  }
  dialogEl.classList.add('active');
}

export function closeNativeDialog(dialogEl, returnValue = '') {
  if (!dialogEl) return;
  dialogEl.classList.remove('active');
  if (typeof dialogEl.close === 'function' && dialogEl.open) {
    dialogEl.close(returnValue);
  } else {
    dialogEl.removeAttribute('open');
  }
}

/**
 * Progressive enhancement fallback for `<dialog closedby="any">` on browsers without native `closedBy`.
 * Checks pointer coordinates against the dialog bounding box on both pointerdown and pointerup
 * so dragging text selection onto the backdrop never accidentally closes the dialog.
 */
export function installDialogLightDismissFallback() {
  if (typeof HTMLDialogElement === 'undefined') return;
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const isOutside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) {
        closeNativeDialog(dialog, 'cancel');
      }
      pressedOutside = false;
    });
  }
}

/**
 * Replaces window.confirm() / window.alert() with an accessible native modal `<dialog>`.
 */
export function showAppDialog({
  title = 'Notice',
  message = '',
  confirmText = 'OK',
  cancelText = null,
  danger = false
}) {
  const dialog = document.getElementById('modal-app-confirm');
  if (!dialog) {
    if (cancelText) return Promise.resolve(window.confirm(message));
    window.alert(message);
    return Promise.resolve(true);
  }

  const titleEl = document.getElementById('app-confirm-title');
  const msgEl = document.getElementById('app-confirm-message');
  const okBtn = document.getElementById('btn-app-confirm-ok');
  const cancelBtn = document.getElementById('btn-app-confirm-cancel');

  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  if (okBtn) {
    okBtn.textContent = confirmText;
    okBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
  }
  if (cancelBtn) {
    if (cancelText) {
      cancelBtn.textContent = cancelText;
      cancelBtn.style.display = '';
    } else {
      cancelBtn.style.display = 'none';
    }
  }

  return new Promise((resolve) => {
    const onClose = () => {
      const val = dialog.returnValue;
      dialog.returnValue = '';
      dialog.classList.remove('active');
      dialog.removeEventListener('close', onClose);
      resolve(val === 'confirm');
    };
    dialog.addEventListener('close', onClose);

    if (okBtn) {
      okBtn.onclick = () => closeNativeDialog(dialog, 'confirm');
    }
    if (cancelBtn) {
      cancelBtn.onclick = () => closeNativeDialog(dialog, 'cancel');
    }

    openNativeDialog(dialog);
  });
}
