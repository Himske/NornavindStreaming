import { useState, useEffect } from 'react';
import axios from 'axios';
import { Container, Typography, Button } from '@mui/material';

export default function App() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    axios.get("/api/")
      .then(res => setMessage(res.data.message))
      .catch(err => console.error(err));
  }, []);
  return (
    <Container>
      <Typography>{message || "Loading..."}</Typography>
      <Button variant="contained">Click Me</Button>
    </Container>
  );
}
