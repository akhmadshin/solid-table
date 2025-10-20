import { createEffect, createMemo, createSignal, For, onCleanup } from 'solid-js'
import { useWindowScrollPosition } from '@solid-primitives/scroll';
import './index.css'

import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  createSolidTable,
} from '@tanstack/solid-table'
import { createVirtualizer } from './solid-virtual'
import { makeData } from './makeData'
import type { ColumnDef, Row, Table } from '@tanstack/solid-table'
import type { Virtualizer } from './solid-virtual'
import type { Person } from './makeData'

const data = makeData(50_000);
// This is a dynamic row height example, which is more complicated, but allows for a more realistic table.
// See https://tanstack.com/virtual/v3/docs/examples/react/table for a simpler fixed row height example.
function App() {
  const columns = createMemo<Array<ColumnDef<Person>>>(
    () => [
      {
        accessorKey: 'id',
        header: 'ID',
        size: 60,
      },
      {
        accessorKey: 'firstName',
        cell: info => info.getValue(),
      },
      {
        accessorFn: row => row.lastName,
        id: 'lastName',
        cell: info => info.getValue(),
        header: () => <span>Last Name</span>,
      },
      {
        accessorKey: 'age',
        header: () => 'Age',
        size: 50,
      },
      {
        accessorKey: 'visits',
        header: () => <span>Visits</span>,
        size: 50,
      },
      {
        accessorKey: 'status',
        header: 'Status',
      },
      {
        accessorKey: 'progress',
        header: 'Profile Progress',
        size: 80,
      },
      {
        accessorKey: 'createdAt',
        header: 'Created At',
        cell: info => info.getValue<Date>().toLocaleString(),
        size: 250,
      },
    ],
    []
  )

  const table = createSolidTable<Person>({
    get data() {
      return data
    },
    columns: columns(),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    debugTable: true,
  })

  // The virtualizer needs to know the scrollable container element
  let tableContainerRef: HTMLDivElement | undefined


  // All important CSS styles are included as inline styles for this example. This is not recommended for your code.
  return (
    <div class="app">
      {process.env.NODE_ENV === 'development' ? (
        <p>
          <strong>Notice:</strong> You are currently running React in
          development mode. Virtualized rendering performance will be slightly
          degraded until this application is built for production.
        </p>
      ) : null}
      ({data.length} rows)
      <div
        class="container"
        ref={el => (tableContainerRef = el || undefined)}
        style={{
          overflow: 'auto', // our scrollable table container
          position: 'relative', // needed for sticky header
          height: '800px', // should be a fixed height
        }}
      >
        {/* Even though we're still using sematic table tags, we must use CSS grid and flexbox for dynamic row heights */}
        <table style={{ display: 'grid' }}>
          <thead
            style={{
              display: 'grid',
              position: 'sticky',
              top: 0,
              'z-index': 1,
            }}
          >
          {table.getHeaderGroups().map(headerGroup => (
            <tr
              style={{ display: 'flex', width: '100%' }}
            >
              {headerGroup.headers.map(header => {
                return (
                  <th
                    style={{
                      display: 'flex',
                      width: `${header.getSize()}px`,
                    }}
                  >
                    <div
                      {...{
                        className: header.column.getCanSort()
                          ? 'cursor-pointer select-none'
                          : '',
                        onClick: header.column.getToggleSortingHandler(),
                      }}
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      ) as any}
                      {{
                        asc: ' 🔼',
                        desc: ' 🔽',
                      }[header.column.getIsSorted() as string] ?? null}
                    </div>
                  </th>
                )
              })}
            </tr>
          ))}
          </thead>
          <TableBodyWrapper
            table={table}
            tableContainerRef={tableContainerRef!}
          />
        </table>
      </div>
    </div>
  )
}

interface TableBodyWrapperProps {
  table: Table<Person>
  tableContainerRef: HTMLDivElement
}

function TableBodyWrapper(props: TableBodyWrapperProps) {
  const rowRefsMap = new Map<number, HTMLTableRowElement>();
  const { rows } = props.table.getRowModel()


  const updateTransforms = (instance: Virtualizer<HTMLDivElement, HTMLTableRowElement>) => {
    instance.getVirtualItems().forEach(virtualRow => {
      const rowRef = rowRefsMap.get(virtualRow.index)
      if (rowRef) {
        rowRef.style.transform = `translateY(${virtualRow.start}px)`
      }
    })
  }

  const rowVirtualizer = createVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: rows.length,
    useAnimationFrameWithResizeObserver: true,
    estimateSize: () => 33, // estimate row height for accurate scrollbar dragging
    getScrollElement: () => props.tableContainerRef,
    // measure dynamic row height, except in firefox because it measures table border height incorrectly
    measureElement:
      typeof window !== 'undefined' &&
      navigator.userAgent.indexOf('Firefox') === -1
        ? element => element?.getBoundingClientRect().height
        : undefined,
    overscan: 5,
    onChange: instance => {
      // requestAnimationFrame(() => {
      instance.getVirtualItems().forEach(virtualRow => {
        const rowRef = rowRefsMap.get(virtualRow.index)
        if (!rowRef) return
        rowRef.style.transform = `translateY(${virtualRow.start}px)`
      })
      // })
    },
  })
  rowVirtualizer.targetWindow = window;


  // Set up the interval when the component mounts
  const intervalId = setInterval(() => {
    rowVirtualizer.measure();
    updateTransforms(rowVirtualizer);
  }, 1000); // Run every 1000 milliseconds (1 second)

  // Clean up the interval when the component unmounts
  onCleanup(() => clearInterval(intervalId));

  return (
    <TableBody
      rowRefsMap={rowRefsMap}
      rowVirtualizer={rowVirtualizer}
      table={props.table}
    />
  )
}

interface TableBodyProps {
  table: Table<Person>
  rowVirtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>
  rowRefsMap: Map<number, HTMLTableRowElement>
}

function TableBody({ rowVirtualizer, table, rowRefsMap }: TableBodyProps) {
  const { rows } = table.getRowModel()
  // let virtualRowIndexes = rowVirtualizer.getVirtualIndexes()
  const [virtualRowIndexes, setVirtualRowIndexes] = createSignal(rowVirtualizer.getVirtualIndexes()); // Initialize a signal for the counter

  const interval = setInterval(
    () => {
      const newVirtualRowIndexes = rowVirtualizer.getVirtualIndexes();
      if (virtualRowIndexes().join() !== newVirtualRowIndexes.join()) {
        setVirtualRowIndexes(newVirtualRowIndexes);
      }
    },
    16
  );

  onCleanup(() => clearInterval(interval)); // Clear the i

  const handleScroll = (e: any) => {
    // Perform actions based on scroll position change
    console.log('Scroll Top:', e.target.scrollTop);
    console.log('Scroll Left:', e.target.scrollLeft);
  };

  console.log('virtualRowIndexes = ', virtualRowIndexes);
  return (
    <tbody
      onScroll={handleScroll}
      style={{
        display: 'grid',
        height: `${rowVirtualizer.getTotalSize()}px`, // tells scrollbar how big the table is
        position: 'relative', // needed for absolute positioning of rows
      }}
    >
    <For each={virtualRowIndexes()}>
      {virtualRowIndex => {
        const row = rows[virtualRowIndex];
        console.log('row = ', row);
        return (
          <TableBodyRow
            row={row}
            rowRefsMap={rowRefsMap}
            rowVirtualizer={rowVirtualizer}
            virtualRowIndex={virtualRowIndex}
          />
        )
      }}
    </For>
    </tbody>
  )
}

interface TableBodyRowProps {
  row: Row<Person>
  rowRefsMap: Map<number, HTMLTableRowElement>
  rowVirtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>
  virtualRowIndex: number
}

function TableBodyRow(props: TableBodyRowProps) {
  return (
    <tr
      data-index={props.virtualRowIndex} // needed for dynamic row height measurement
      ref={node => {
        if (node && typeof props.virtualRowIndex !== 'undefined') {
          props.rowVirtualizer.measureElement(node) // measure dynamic row height
          props.rowRefsMap.set(props.virtualRowIndex, node) // store ref for virtualizer to apply scrolling transforms
        }
      }}
      style={{
        display: 'flex',
        position: 'absolute',
        width: '100%',
      }}
    >
      <For each={props.row.getVisibleCells()}>
        {cell => {
          return (
            <td
              style={{
                display: 'flex',
                width: `${cell.column.getSize()}px`,
              }}
            >
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </td>
          )
        }}
      </For>
    </tr>
  )
}

export default App;