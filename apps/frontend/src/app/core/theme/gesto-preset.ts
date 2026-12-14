import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/*
 * Tema de Gestocolecciones (DESIGN.md): estilo «pegatina de coleccionista».
 * - Primario uva intenso; los colores de colecciones y estados viven en styles.scss.
 * - Neutros cálidos de papel (crema) y tinta violeta muy oscura en lugar de negro.
 * - Formas redondeadas; botones y etiquetas en píldora.
 * Cada valor cumple AA (4,5:1 texto, 3:1 controles) en claro y oscuro.
 */

/** Uva: primario saturado con buena lectura en blanco desde el 600. */
const grape = {
  50: '#f4efff',
  100: '#e9dfff',
  200: '#d4c2ff',
  300: '#b69aff',
  400: '#9670ff',
  500: '#7c4dff',
  600: '#6934f0',
  700: '#5724d1',
  800: '#461ea8',
  900: '#391c85',
  950: '#22104f',
};

/** Neutros de papel cálido, de la página a la tinta. */
const paper = {
  0: '#ffffff',
  50: '#fffaf2',
  100: '#fbf2e4',
  200: '#f1e4d0',
  300: '#e0cfb6',
  400: '#b3a28c',
  500: '#857565',
  600: '#64584d',
  700: '#4a3f48',
  800: '#2f2540',
  900: '#1f1633',
  950: '#140d24',
};

export const GestoPreset = definePreset(Aura, {
  primitive: {
    borderRadius: { none: '0', xs: '6px', sm: '10px', md: '12px', lg: '16px', xl: '22px' },
  },
  semantic: {
    primary: {
      ...grape,
      color: 'light-dark({primary.600}, {primary.300})',
      contrastColor: 'light-dark(#ffffff, {surface.950})',
      hoverColor: 'light-dark({primary.700}, {primary.200})',
      activeColor: 'light-dark({primary.800}, {primary.100})',
    },
    surface: paper,
    text: {
      color: 'light-dark({surface.900}, {surface.50})',
      hoverColor: 'light-dark({surface.950}, {surface.0})',
      mutedColor: 'light-dark({surface.600}, {surface.300})',
      hoverMutedColor: 'light-dark({surface.700}, {surface.200})',
    },
    content: {
      background: 'light-dark({surface.0}, {surface.900})',
      hoverBackground: 'light-dark({surface.100}, {surface.800})',
      borderColor: 'light-dark({surface.900}, {surface.600})',
    },
    formField: {
      borderColor: 'light-dark({surface.400}, {surface.600})',
      hoverBorderColor: 'light-dark({surface.900}, {surface.300})',
      borderRadius: '{border.radius.md}',
    },
    focusRing: { width: '3px', style: 'solid', color: '{primary.400}', offset: '2px' },
    typography: { fontSize: '1rem' },
  },
  components: {
    button: {
      root: {
        borderRadius: '999px',
        paddingX: '1.25rem',
        paddingY: '0.625rem',
        label: { fontWeight: '800' },
      },
    },
    tag: {
      root: {
        borderRadius: '999px',
        fontSize: '0.8125rem',
        fontWeight: '800',
        padding: '0.25rem 0.625rem',
      },
    },
    dialog: { root: { borderRadius: '{border.radius.xl}' } },
  },
});
