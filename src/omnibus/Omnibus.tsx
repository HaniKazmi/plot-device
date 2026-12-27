import { lazy, Suspense } from "react";
import { firstSheetError, useLibrary } from "../app/library";
import { usePrefetch } from "../app/tabEntry";
import { SheetErrorSnackbar } from "../common/SheetErrorSnackbar";
import { useFilterReducer } from "./filters";
import { applyFilter, filterSlice } from "../common/filterReducer";

const loadGraphs = () => import("./Graphs");

const Graphs = lazy(loadGraphs);

const Omnibus = () => {
  usePrefetch(loadGraphs);
  // The library and the union it was flattened from, both answered above: one is defined exactly
  // when the other is, so the page has a single test for whether all four sheets are here.
  const { whole: library, items: data, error } = useLibrary();

  const [filterState] = useFilterReducer();

  const notice = <SheetErrorSnackbar error={firstSheetError(error)} />;

  const filteredData = data ? applyFilter(data, filterState.filter) : undefined;
  const upToData =
    data && filteredData ? filterSlice(data, filteredData, filterState.filter, filterState.filterUpTo) : undefined;
  const fieldData =
    data && filteredData ? filterSlice(data, filteredData, filterState.filter, filterState.filterFields) : undefined;

  return (
    <>
      {library && data && filteredData && upToData && fieldData && (
        <Suspense>
          <Graphs
            library={library}
            data={filteredData}
            upTo={upToData}
            fieldData={fieldData}
            filterState={filterState}
          />
        </Suspense>
      )}
      {notice}
    </>
  );
};

export default Omnibus;
