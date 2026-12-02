import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { json, post } from "../../app/apiClient";
import type { CourseProposal } from "../../../shared/contracts/study";

export function ProposalPanel({ courseId, canSuggest }: { courseId: string; canSuggest: boolean }) {
  const query = useQueryClient();
  const key = ["proposals", courseId];
  const path = "/api/course/" + encodeURIComponent(courseId) + "/proposals";
  const proposals = useQuery({ queryKey: key, queryFn: ({ signal }) => json<{ proposals: CourseProposal[] }>(path, { signal }) });
  const action = useMutation({
    mutationFn: (pathSuffix: string) => json(path + pathSuffix, post({})),
    onSuccess: () => void query.invalidateQueries({ queryKey: key }),
  });
  const active = proposals.data?.proposals.find((item) => item.state === "pending");
  return <section className="proposal-preview" aria-label="Course plan">
    {active ? <>
      <small>Proposed next lesson</small>
      <strong dir="auto">{active.title}</strong>
      <p>{active.reason}</p>
      <p>This adds a lesson at the end of your course.</p>
      <div className="saved-actions">
        <button className="primary-button" type="button" disabled={action.isPending} onClick={() => action.mutate("/" + active.id + "/apply")}>Apply proposal</button>
        <button className="subtle-button" type="button" disabled={action.isPending} onClick={() => action.mutate("/" + active.id + "/dismiss")}>Dismiss proposal</button>
      </div>
    </> : canSuggest && <button className="secondary-button" type="button" disabled={action.isPending} onClick={() => action.mutate("")}>Suggest a course change</button>}
    {action.error && <p className="error-text" role="alert">{action.error.message}</p>}
    {action.isSuccess && !active && proposals.data?.proposals.some((item) => item.state === "applied") && <p role="status">Course change queued.</p>}
    {proposals.error && <p className="error-text" role="status">{proposals.error.message}</p>}
  </section>;
}
