// Configuración de Tailwind (CDN): paleta de gala + tipografías
tailwind.config = {
  theme: {
    extend: {
      colors: {
        noche: '#0A0E17',   // negro / azul medianoche
        noche2: '#111827',
        oro: '#D4AF37',     // dorado metálico
        oro2: '#F5D77A',
        neonr: '#FF2D55',   // rojo neón del afiche
        neonb: '#2D7BFF',   // azul neón del afiche
        amarillo: '#FFD60A',
      },
      fontFamily: {
        display: ['"Playfair Display"', 'serif'],
        sans: ['Poppins', 'system-ui', 'sans-serif'],
        brush: ['"Kaushan Script"', 'cursive'],
      },
    },
  },
};
