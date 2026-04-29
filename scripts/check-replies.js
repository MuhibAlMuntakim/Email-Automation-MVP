const { checkReplies } = require("../src/campaignService");

checkReplies()
  .then((result) => {
    console.log(`Detected ${result.detected} replies.`);
  })
  .catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
