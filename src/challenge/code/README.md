# Code Comprehension Puzzles

A challenge type that tests code understanding through execution prediction.

## Concept

Present a code snippet and ask questions about its behavior, output, or variable state. LLMs excel at code comprehension; humans must mentally execute or trace through code.

### Example Challenge

```python
def process_items(items):
    result = []
    for i, item in enumerate(items):
        if i % 2 == 0:
            result.append(item.upper())
        elif item[0] in 'aeiou':
            result.append(item[::-1])
        else:
            result.append(item.lower())
    return ' '.join(result)

input_data = ["Apple", "banana", "Cherry", "date", "Elderberry"]

QUESTION: What is the output of process_items(input_data)?
```

### Example Challenge 2

```javascript
const data = [
  { name: 'A', value: 10 },
  { name: 'B', value: 20 },
  { name: 'C', value: 30 }
];

const result = data
  .filter(x => x.value > 15)
  .map(x => x.name)
  .join(', ');

QUESTION: What is the value of result?
ANSWER: B, C
```

### Why This Filters Humans

- Requires mental execution of code logic
- Multiple transformations (filter, map, etc.)
- String manipulation rules
- Array indexing and iteration
- Humans make mental execution errors; LLMs parse code systematically
- Values are randomized, but valid to ensure scripting is very difficult

## Implementation Details

### Types (`types.ts`)

```typescript
export type Language = 'python' | 'javascript' | 'typescript' | 'rust' | 'go';

export interface CodeSnippet {
  language: Language;
  code: string;
  input?: string;  // Optional input to process
}

export interface CodeChallengeResult {
  answer: string;
  text: string;
  seed: string;
  language: Language;
}
```

### Generator Logic

1. **Template Library**: Pre-built code templates for:
   - Array/object transformations
   - String manipulation
   - Loop patterns
   - Conditional logic
   - Function composition
2. **Variable Injection**: Inject random but valid values
3. **Question Types**:
   - "What is the output?"
   - "What is the value of X?"
   - "How many items in the result?"
   - "What does function return?"

### Difficulty Levels

| Level | Complexity | Languages | Multi-step |
|-------|-----------|-----------|------------|
| Easy | Simple loops/conditionals | Python, JS | 2 steps |
| Medium | Array methods | Python, JS, TS | 3-4 steps |
| Hard | Nested structures | Any language | 5+ steps |

## Usage

```typescript
import { createBotcha } from 'botcha';

const botcha = createBotcha({
  challengeConfig: {
    challengeType: 'code',
    codeConfig: {
      language: 'python',
      difficulty: 'medium',
      includeInput: true,
    },
  },
});
```

## Sample Templates

### JavaScript Array Methods

```javascript
const result = [1, 2, 3, 4, 5]
  .filter(n => n > 2)
  .map(n => n * 2)
  .reduce((a, b) => a + b);

QUESTION: What is the value of result?
ANSWER: 18
```

### Python String Ops

```python
text = "hello world"
words = text.split(' ')
result = [w.capitalize() for w in words]
joined = '-'.join(result)

QUESTION: What is the value of joined?
ANSWER: Hello-World
```

## Roadmap

- [ ] More language templates (Rust, Go)
- [ ] Class/OO code patterns
- [ ] Async/await puzzles
- [ ] Error prediction challenges
- [ ] Code output visualization
