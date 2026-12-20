function closeSideDrawer() {
  const sideDrawers = document.querySelectorAll('side-drawer, cart-drawer');
  [...sideDrawers].forEach(drawer => drawer.close());
}

function hideModalDialog() {
  const modalDialogs = document.querySelectorAll('modal-dialog, quick-add-modal');
  [...modalDialogs].forEach(modal => modal.hide());
}

if (Shopify && Shopify.designMode) {
  document.addEventListener('shopify:block:select', () => {
    closeSideDrawer();
    hideModalDialog();
  });
  document.addEventListener('shopify:block:deselect', () => {
    closeSideDrawer();
    hideModalDialog();
  });
  document.addEventListener('shopify:section:load', () => {
    closeSideDrawer();
    hideModalDialog();
  });
  document.addEventListener('shopify:section:reorder', () => {
    closeSideDrawer();
    hideModalDialog();
  });
  document.addEventListener('shopify:section:select', () => {
    closeSideDrawer();
    hideModalDialog();
  });
  document.addEventListener('shopify:section:deselect', () => {
    closeSideDrawer();
    hideModalDialog();
  });
  document.addEventListener('shopify:inspector:activate', () => {
    closeSideDrawer();
    hideModalDialog();
  });
  document.addEventListener('shopify:inspector:deactivate', () => {
    closeSideDrawer();
    hideModalDialog();
  });
}