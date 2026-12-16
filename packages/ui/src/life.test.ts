import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { type Colony, GLIDER, nextGeneration, type Shape, SPROUT } from "./life"

const COLUMNS = 40
const ROWS = 40
const place = (shape: Shape, x: number, y: number, energy = 1): Colony =>
  new Map(shape.map(([dx, dy]) => [(y + dy) * COLUMNS + x + dx, energy]))
const cells = (colony: Colony) => [...colony.keys()].sort((a, b) => a - b)
const run = (colony: Colony, times: number, random = () => 1) => {
  for (let time = 0; time < times; time++) colony = nextGeneration(colony, COLUMNS, ROWS, random)
  return colony
}

describe("life", () => {
  it("a row of three cells blinks", () => {
    const row: Shape = [
      [-1, 0],
      [0, 0],
      [1, 0],
    ]
    const column: Shape = [
      [0, -1],
      [0, 0],
      [0, 1],
    ]
    assert.deepEqual(cells(run(place(row, 9, 9), 1)), cells(place(column, 9, 9)))
    assert.deepEqual(cells(run(place(row, 9, 9), 2)), cells(place(row, 9, 9)))
  })

  it("a glider moves one cell down and to the right in four generations", () => {
    assert.deepEqual(cells(run(place(GLIDER, 9, 9), 4)), cells(place(GLIDER, 10, 10)))
  })

  it("a colony does not go around the edge of the grid", () => {
    const row: Shape = [
      [0, -1],
      [0, 0],
      [0, 1],
    ]
    for (const at of cells(run(place(row, 0, 9), 1))) assert.ok(at % COLUMNS < 2)
  })

  it("every colony ends", () => {
    assert.equal(run(place(SPROUT, 20, 20), 46).size, 0)
  })
})
