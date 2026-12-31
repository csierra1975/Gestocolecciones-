import { definePreset } from '@primeuix/themes';
import base from '@primeuix/themes/aura/base';
import badge from '@primeuix/themes/aura/badge';
import button from '@primeuix/themes/aura/button';
import card from '@primeuix/themes/aura/card';
import checkbox from '@primeuix/themes/aura/checkbox';
import chip from '@primeuix/themes/aura/chip';
import confirmdialog from '@primeuix/themes/aura/confirmdialog';
import dialog from '@primeuix/themes/aura/dialog';
import iconfield from '@primeuix/themes/aura/iconfield';
import image from '@primeuix/themes/aura/image';
import inputnumber from '@primeuix/themes/aura/inputnumber';
import inputtext from '@primeuix/themes/aura/inputtext';
import message from '@primeuix/themes/aura/message';
import multiselect from '@primeuix/themes/aura/multiselect';
import password from '@primeuix/themes/aura/password';
import progressbar from '@primeuix/themes/aura/progressbar';
import progressspinner from '@primeuix/themes/aura/progressspinner';
import rating from '@primeuix/themes/aura/rating';
import ripple from '@primeuix/themes/aura/ripple';
import select from '@primeuix/themes/aura/select';
import selectbutton from '@primeuix/themes/aura/selectbutton';
import skeleton from '@primeuix/themes/aura/skeleton';
import tag from '@primeuix/themes/aura/tag';
import textarea from '@primeuix/themes/aura/textarea';
import togglebutton from '@primeuix/themes/aura/togglebutton';
import tooltip from '@primeuix/themes/aura/tooltip';
import virtualscroller from '@primeuix/themes/aura/virtualscroller';

/*
 * Tema de Gestocolecciones (DESIGN.md): estilo «pegatina de coleccionista».
 * - Primario bermellón; los colores de colecciones y estados viven en styles.scss.
 * - Neutros cálidos de papel (washi) y tinta sumi, un negro cálido.
 * - Formas redondeadas; botones y etiquetas en píldora.
 * Cada valor cumple AA (4,5:1 texto, 3:1 controles) en claro y oscuro.
 */

/** Bermellón: primario, el rojo de las marcas de Amaterasu. */
const vermilion = {
  50: '#fff1ee',
  100: '#ffe0da',
  200: '#ffc2b6',
  300: '#ff9a87',
  400: '#f76a52',
  500: '#e53b22',
  600: '#c92410',
  700: '#a81c0b',
  800: '#891a0d',
  900: '#6f1a11',
  950: '#3d0904',
};

/** Neutros de papel washi, de la página a la tinta sumi. */
const paper = {
  0: '#fffcf4',
  50: '#fbf1dc',
  100: '#f5e7ca',
  200: '#ebd9b4',
  300: '#d8c196',
  400: '#a89472',
  500: '#7d6c53',
  600: '#5c4f42',
  700: '#433a36',
  800: '#2b232c',
  900: '#1c1620',
  950: '#100c13',
};

/**
 * Aura solo con los componentes de PrimeNG que usa la web, directamente o por dentro de otro: el
 * preset va en el bundle inicial y completo pesa más del doble. Al estrenar un componente hay que
 * añadirlo aquí o saldría sin sus tokens; lo comprueba `gesto-preset.spec.ts`.
 */
const aura = {
  ...base,
  components: {
    badge,
    button,
    card,
    checkbox,
    chip,
    confirmdialog,
    dialog,
    iconfield,
    image,
    inputnumber,
    inputtext,
    message,
    multiselect,
    password,
    progressbar,
    progressspinner,
    rating,
    ripple,
    select,
    selectbutton,
    skeleton,
    tag,
    textarea,
    togglebutton,
    tooltip,
    virtualscroller,
  },
};

/**
 * Texto de un aviso (`p-message`). Aura usa el tono 600 de cada color sobre su tono 50, y se queda
 * entre 2,6:1 y 4,3:1; con el 800 (y el 300 en oscuro) pasa de 4,5:1.
 */
const messageText = (color: string) => {
  const text = `light-dark({${color}.800}, {${color}.300})`;
  return { color: text, outlined: { color: text }, simple: { color: text } };
};

/** Texto de los botones sin relleno: el 500 de Aura no llega a 4,5:1 sobre el papel. */
const plainButtonText = {
  secondary: { color: 'light-dark({surface.600}, {surface.300})' },
  danger: { color: 'light-dark({red.700}, {red.300})' },
};

/** Los botones secundarios son cartulina con texto de tinta: el rojo es solo de la acción principal. */
const inkText = 'light-dark({surface.900}, {surface.0})';

export const GestoPreset = definePreset(aura, {
  primitive: {
    borderRadius: { none: '0', xs: '6px', sm: '10px', md: '12px', lg: '16px', xl: '22px' },
  },
  semantic: {
    primary: {
      ...vermilion,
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
      invalidBorderColor: 'light-dark({red.600}, {red.300})',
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
        danger: {
          background: 'light-dark({red.700}, {red.400})',
          hoverBackground: 'light-dark({red.800}, {red.300})',
          activeBackground: 'light-dark({red.900}, {red.200})',
        },
      },
      outlined: {
        ...plainButtonText,
        primary: { color: inkText },
        secondary: { color: inkText },
        contrast: { color: inkText },
      },
      text: plainButtonText,
    },
    tag: {
      root: {
        borderRadius: '999px',
        fontSize: '0.8125rem',
        fontWeight: '800',
        padding: '0.25rem 0.625rem',
      },
    },
    message: {
      info: messageText('blue'),
      success: messageText('green'),
      warn: messageText('yellow'),
      error: messageText('red'),
    },
    togglebutton: {
      root: {
        color: 'light-dark({surface.600}, {surface.300})',
        checkedColor: 'var(--gc-on-color)',
      },
      icon: { color: 'light-dark({surface.600}, {surface.300})' },
      // La opción elegida, en amarillo sol como las pestañas y la navegación.
      content: { checkedBackground: 'var(--gc-sun)' },
    },
    dialog: { root: { borderRadius: '{border.radius.xl}' } },
  },
});
