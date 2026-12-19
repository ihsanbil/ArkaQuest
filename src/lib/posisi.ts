// Posisi & arah hadap pemain lokal, ditulis Player setiap frame dan dibaca
// peta mini (HUD) lewat requestAnimationFrame. Objek biasa tanpa three.js,
// jadi HUD tidak perlu mengimpor modul 3D.

export const posisiPemain = { x: 0, y: 0, z: 0, /** arah hadap (radian, 0 = menghadap +Z) */ yaw: 0 };
