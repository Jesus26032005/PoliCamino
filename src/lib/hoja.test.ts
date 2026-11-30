import { describe, expect, it } from 'vitest'
import { alturaAlSoltar } from './hoja'

// Pantalla de 812 px: max arriba (100), medio (520), min abajo (724).
const T = { max: 100, medio: 520, min: 724 }

describe('alturaAlSoltar', () => {
  it('soltando despacio, va a la altura más cercana', () => {
    expect(alturaAlSoltar(130, 0, T)).toBe('max')
    expect(alturaAlSoltar(690, 0, T)).toBe('min')
    expect(alturaAlSoltar(480, 0.1, T)).toBe('medio')
  })
  it('un desliz rápido corto avanza a la siguiente altura en su dirección', () => {
    expect(alturaAlSoltar(640, -2, T)).toBe('medio') // desde abajo, un poco hacia arriba
    expect(alturaAlSoltar(470, -1, T)).toBe('max')
    expect(alturaAlSoltar(160, 1.5, T)).toBe('medio')
  })
  it('arrastrar hasta un extremo y soltar en movimiento se queda ahí', () => {
    expect(alturaAlSoltar(740, 2, T)).toBe('min')
    expect(alturaAlSoltar(90, -3, T)).toBe('max')
  })
})
