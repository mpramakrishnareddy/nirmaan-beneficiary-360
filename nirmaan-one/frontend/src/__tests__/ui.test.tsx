import { render, screen, fireEvent } from "@testing-library/react";
import { Pagination, StatusBadge, fmtDate } from "../components/ui";
import { qs } from "../lib/api";

describe("ui helpers", () => {
  it("formats dates in Indian style", () => {
    expect(fmtDate("2024-03-05")).toMatch(/05 Mar 2024/);
    expect(fmtDate(null)).toBe("-");
  });

  it("renders status badges with readable text", () => {
    render(<StatusBadge status="dropped_out" />);
    expect(screen.getByText("dropped out")).toBeInTheDocument();
  });

  it("paginates and disables at the edges", () => {
    const onPage = vi.fn();
    render(<Pagination page={1} pageSize={25} total={60} onPage={onPage} />);
    expect(screen.getByText("1-25 of 60")).toBeInTheDocument();
    expect(screen.getByText("Previous")).toBeDisabled();
    fireEvent.click(screen.getByText("Next"));
    expect(onPage).toHaveBeenCalledWith(2);
  });

  it("builds query strings and skips empty values", () => {
    expect(qs({ a: 1, b: "", c: undefined, d: ["x", "y"] })).toBe("?a=1&d=x&d=y");
    expect(qs({})).toBe("");
  });
});
