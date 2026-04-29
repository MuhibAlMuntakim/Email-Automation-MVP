const { sendDueFollowUps } = require("../src/campaignService");

sendDueFollowUps()
  .then((results) => {
    console.log(`Processed ${results.length} follow-ups.`);
    for (const result of results) {
      console.log(`${result.ok ? "OK" : "FAILED"} ${result.id} ${result.error || ""}`);
    }
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
