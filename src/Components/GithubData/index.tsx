import { SectionTitle } from "@/Components/CommonElements";
import { useEffect, useState } from "react";
import { GithubCalendar } from "./GithubCalendar";
import { TGithubContributionYearData, getGithubContributionCalendars } from "./services";

const GithubData = ({ username }: { username?: string }) => {
  const [data, setData] = useState<TGithubContributionYearData[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function getData() {
      if (!username) {
        return;
      }

      const githubData: TGithubContributionYearData[] = await getGithubContributionCalendars(username);

      if (!mounted) {
        return;
      }

      setData(githubData);
      setError(null);
    }

    getData().catch((err: unknown) => {
      if (!mounted || !username) {
        return;
      }

      const message = err instanceof Error ? err.message : "Failed to fetch GitHub contributions.";

      setError(message);
      setData([]);
    });

    return () => {
      mounted = false;
    };
  }, [username]);

  return (
    <>
      {data ? (
        <>
          <SectionTitle
            as="h3"
            style={{ fontSize: "2rem", margin: "2rem 0 2rem 0" }}
          >
            My Github Contributions
          </SectionTitle>
          <div style={{ marginBottom: "4rem" }}>
            {error ? <p>{error}</p> : <GithubCalendar yearlyCalendars={data} />}
          </div>
        </>
      ) : null}
    </>
  );
};

export default GithubData;
