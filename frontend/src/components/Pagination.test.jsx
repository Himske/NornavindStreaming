// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Pagination from './Pagination'

let root
let container

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  delete globalThis.IS_REACT_ACT_ENVIRONMENT
})

const render = (props) => act(async () => root.render(<Pagination onPageChange={() => {}} {...props} />))
const numbers = () => [...container.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))
  .filter((label) => /^Page \d+$/.test(label))

it('shows a window of page numbers around the current page', async () => {
  await render({ page: 10, totalPages: 20 })
  expect(numbers()).toEqual(['Page 8', 'Page 9', 'Page 10', 'Page 11', 'Page 12'])
  expect(container.querySelector('[aria-current="page"]').textContent).toBe('10')
})

it('keeps the window inside the range and disables arrows at the edges', async () => {
  await render({ page: 1, totalPages: 20 })
  expect(numbers()).toEqual(['Page 1', 'Page 2', 'Page 3', 'Page 4', 'Page 5'])
  expect(container.querySelector('[aria-label="First page"]').disabled).toBe(true)
  expect(container.querySelector('[aria-label="Last page"]').disabled).toBe(false)
})

it('navigates with first and last arrows', async () => {
  const onPageChange = vi.fn()
  await render({ page: 5, totalPages: 9, onPageChange })
  await act(async () => container.querySelector('[aria-label="First page"]').click())
  await act(async () => container.querySelector('[aria-label="Last page"]').click())
  expect(onPageChange.mock.calls).toEqual([[1], [9]])
})

it('renders nothing for a single page', async () => {
  await render({ page: 1, totalPages: 1 })
  expect(container.querySelector('nav')).toBeNull()
})
