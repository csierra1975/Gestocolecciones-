import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/*
 * Tema de Gestocolecciones (DESIGN.md): colorido y amable, con contrastes suaves.
 * - Primario violeta; los colores de las colecciones y estados viven en styles/tokens.
 * - Superficies neutras con un leve tinte lavanda: nada de blanco y negro puros de oficina.
 * - Formas redondeadas y botones en píldora.
 * Cada valor se elige para cumplir AA (4,5:1 texto, 3:1 controles) en claro y oscuro.
 */

/** Neutros con tinte lavanda, del más claro al más oscuro. */
const lavenderSurface = {
  0: '#ffffff',
  50: '#faf8fd',
  100: '#f3f0f9',
  200: '#e7e2f1',
  300: '#d4cde3',
  400: '#a9a1bd',
  500: '#7c7493',
  600: '#5f5875',
  700: '#47415a',
  800: '#322d42',
  900: '#221e2e',
  950: '#16131f',
};

export const GestoPreset = definePreset(Aura, {
  primitive: {
    borderRadius: { none: '0', xs: '6px', sm: '10px', md: '14px', lg: '18px', xl: '24px' },
  },
  semantic: {
    primary: {
      50: '{violet.50}',
      100: '{violet.100}',
      200: '{violet.200}',
      300: '{violet.300}',
      400: '{violet.400}',
      500: '{violet.500}',
      600: '{violet.600}',
      700: '{violet.700}',
      800: '{violet.800}',
      900: '{violet.900}',
      950: '{violet.950}',
      color: 'light-dark({primary.600}, {primary.300})',
      contrastColor: 'light-dark(#ffffff, {surface.950})',
      hoverColor: 'light-dark({primary.700}, {primary.200})',
      activeColor: 'light-dark({primary.800}, {primary.100})',
    },
    surface: lavenderSurface,
    text: {
      color: 'light-dark({surface.800}, {surface.100})',
      hoverColor: 'light-dark({surface.900}, {surface.0})',
      mutedColor: 'light-dark({surface.600}, {surface.400})',
      hoverMutedColor: 'light-dark({surface.700}, {surface.300})',
    },
    content: {
      background: 'light-dark({surface.0}, {surface.900})',
      hoverBackground: 'light-dark({surface.100}, {surface.800})',
      borderColor: 'light-dark({surface.200}, {surface.800})',
    },
    focusRing: { width: '2px', style: 'solid', color: '{primary.color}', offset: '2px' },
    typography: { fontSize: '1rem' },
  },
  components: {
    button: {
      root: {
        borderRadius: '999px',
        paddingX: '1.125rem',
        paddingY: '0.625rem',
        label: { fontWeight: '700' },
      },
    },
    tag: {
      root: {
        borderRadius: '999px',
        fontSize: '0.8125rem',
        fontWeight: '700',
        padding: '0.25rem 0.625rem',
      },
    },
    dialog: { root: { borderRadius: '{border.radius.xl}' } },
  },
});
